import { describe, expect, it } from 'vitest'
import { createKnoxApi, normalizeUserInfoPayload } from '../packages/pengbao-desktop-knox-mail/lib/knox-api.js'
import { buildSendPayload, parseAddressList, textToHtml } from '../packages/pengbao-desktop-knox-mail/lib/compose.js'
import { KnoxApiError, KnoxAuthError } from '../packages/pengbao-desktop-knox-mail/lib/errors.js'

function jsonResponse(body, status = 200, headers = {}) {
  return {
    status,
    headers: { 'content-type': 'application/json', ...headers },
    body: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))
  }
}

function createMockApi(handler) {
  const requests = []
  const api = createKnoxApi({
    request: async (url, init = {}) => {
      const request = { url, ...init }
      requests.push(request)
      const result = await handler(url, init, requests.length - 1)
      if (result && result.status !== undefined && result.body !== undefined) return result
      return jsonResponse(result ?? {})
    }
  })
  return { api, requests }
}

function jsonBody(request) {
  return typeof request.body === 'string' ? JSON.parse(request.body) : undefined
}

describe('Knox mail REST API client', () => {
  it('lists folders with the real myFolderEnabled flag and normalizes counts', async () => {
    const { api, requests } = createMockApi(async () => [
      {
        folderID: 1,
        folderName: 'INBOX',
        folderSize: 0,
        parentID: 0,
        mailCount: 356,
        unreadMailCount: 0,
        workingFlag: false,
        totalSize: 0
      },
      { folderID: 100, folderName: '日常通知', parentID: 0, mailCount: 846, unreadMailCount: 2, folderSize: 1200 }
    ])
    const folders = await api.listFolders()
    expect(requests[0].method).toBe('POST')
    expect(requests[0].url).toContain('/mail/rest/v1/folders/list?myFolderEnabled=N')
    expect(jsonBody(requests[0])).toEqual({})
    expect(folders).toHaveLength(2)
    expect(folders[0]).toMatchObject({ id: 1, name: 'INBOX', parentId: 0, totalCount: 356, unreadCount: 0, size: 0 })
    expect(folders[1]).toMatchObject({ id: 100, name: '日常通知', totalCount: 846, unreadCount: 2, size: 1200 })

    await api.listFolders({ myFolderEnabled: true })
    expect(requests[1].url).toContain('/mail/rest/v1/folders/list?myFolderEnabled=Y')
  })

  it('sends the real mails/list payload and normalizes headerVOs fields', async () => {
    const { api, requests } = createMockApi(async () => ({
      totalCount: 356,
      listSize: 1,
      unreadMailCount: 0,
      conditionVO: { cursor: 'abc', pageNo: 2 },
      headerVOs: [{
        mailID: 'MID-42',
        mailSeq: 49408,
        folderID: 1,
        date: '2026-12-29T05:50:36.138+00:00',
        localdate: '2026-12-29 13:50',
        subject: 'Quarterly report',
        originalSubject: 'Quarterly report',
        from: { name: 'Alice', email: 'alice@samsung.net' },
        fromName: 'Alice',
        fromAddress: 'alice@samsung.net',
        firstRecp: { name: 'Me', email: 'me@samsung.net' },
        recipientVOs: [
          { name: 'Me', email: 'me@samsung.net', recipientType: 'TO' },
          { name: 'Bob', email: 'bob@samsung.net', recipientType: 'CC' }
        ],
        openYN: false,
        attachYN: true,
        pinYN: false,
        priority: 3,
        realSize: 1024,
        size: '1.0 K',
        contentSummary: 'Summary text',
        attaches: [{
          index: 0,
          fileName: 'report.pdf',
          fileSize: 1024,
          filePath: '/ML/m/20261229/r1',
          pathEcpt: true,
          attachType: 'server',
          extension: 'pdf'
        }]
      }]
    }))
    const result = await api.listMails({ folder: 'INBOX', page: 2, limit: 10 })
    const request = requests[0]
    expect(request.url).toContain('/mail/rest/v1/mails/list?form=lnb')
    expect(jsonBody(request)).toEqual({
      pageNo: 2,
      sortOrder: false,
      sortType: 'DATE',
      currentPage: 2,
      filterVOList: [],
      folderID: 1,
      subFolderCheck: false,
      searchVOList: [],
      searchType: 'detail',
      and: true,
      cursor: '',
      relatedView: false,
      count: 10,
      pageNavigation: 'S'
    })
    expect(result).toMatchObject({ totalCount: 356, listSize: 1, cursor: 'abc', page: 2, limit: 10 })
    expect(result.mails[0]).toMatchObject({
      id: '1:49408',
      mailID: 'MID-42',
      folderId: 1,
      mailSeq: 49408,
      subject: 'Quarterly report',
      from: { name: 'Alice', email: 'alice@samsung.net' },
      to: [{ name: 'Me', email: 'me@samsung.net' }],
      cc: [{ name: 'Bob', email: 'bob@samsung.net' }],
      bcc: [],
      date: '2026-12-29 13:50',
      read: false,
      pinned: false,
      hasAttachments: true,
      size: 1024,
      preview: 'Summary text'
    })
    expect(result.mails[0].attachments).toEqual([
      { index: 0, fileName: 'report.pdf', fileSize: 1024, attachType: 'server' }
    ])
    expect('threadId' in result.mails[0]).toBe(false)
    expect('docSecuType' in result.mails[0]).toBe(false)

    await api.listMails({ folder: 'INBOX', limit: 10, unread: true })
    const filtered = requests[1]
    expect(filtered.url).toBe('https://kor3.samsung.net/mail/rest/v1/filters/search')
    expect(jsonBody(filtered)).toMatchObject({
      folderID: 1,
      count: 10,
      filterVOList: [{ filterType: 'OPEN', filterValue: 'N' }]
    })
  })

  it('searches with keyin search and supports simple/detail fallback modes', async () => {
    const { api, requests } = createMockApi(async () => ({ totalCount: 1, headerVOs: [{ folderID: 1, mailSeq: 7, title: 'Invoice' }] }))
    const keyin = await api.searchMails({ query: 'invoice', limit: 5 })
    expect(requests[0].url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/keyin/search')
    expect(jsonBody(requests[0])).toEqual({
      keyInSearchText: 'invoice',
      count: 5,
      pageNo: 1,
      folderID: 0,
      filterVOList: [],
      sortOrder: false,
      sortType: 'DATE'
    })
    expect(keyin.mails[0].id).toBe('1:7')

    await api.searchMails({ query: 'from alice', mode: 'detail', field: 'from', limit: 3 })
    expect(requests[1].url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/detail/search')
    expect(jsonBody(requests[1])).toMatchObject({ searchType: 'detail', from: 'from alice', folderID: 0, count: 3 })

    await api.searchMails({ query: 'body', mode: 'simple', field: 'content', limit: 3 })
    expect(requests[2].url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/simple/search')
    expect(jsonBody(requests[2]).searchVOList).toEqual([{ searchVOType: 'content', key: 'body' }])

    await expect(api.searchMails({ query: '   ' })).rejects.toMatchObject({ code: 'KNOX_API_ERROR', upstreamCode: 'EMPTY_QUERY' })
  })

  it('reads a mail detail with real response fields, markdown and attachment metadata', async () => {
    const { api, requests } = createMockApi(async () => ({
      mailID: 'MID-42',
      folderID: 1,
      mailSeq: 42,
      subject: 'Quarterly report',
      from: { name: 'Alice', email: 'alice@samsung.net' },
      toRecipients: [{ name: 'Me', email: 'me@samsung.net', recipientType: 'TO' }],
      ccRecipients: [],
      bccRecipients: [],
      localdate: '2026-12-28 09:30',
      openYN: false,
      attachYN: true,
      docSecuType: 'PERSONAL',
      contentHtml: '<p>Hello</p>',
      parsedContent: { markdown: '# Hello' },
      attaches: [{
        index: 0,
        fileName: 'report.pdf',
        fileSize: 1024,
        filePath: '/ML/m/20261228/r1',
        attachType: 'server',
        pathEcpt: true
      }]
    }))
    const mail = await api.readMail({ folder: 1, mailSeq: 42 })
    expect(requests[0].url).toContain('/mail/rest/v1/mails/read?folderID=1&mailSeq=42&markdown=true')
    expect(requests[0].method).toBe('POST')
    expect(jsonBody(requests[0])).toEqual({})
    expect(mail).toMatchObject({
      id: '1:42',
      mailID: 'MID-42',
      subject: 'Quarterly report',
      from: { name: 'Alice', email: 'alice@samsung.net' },
      to: [{ name: 'Me', email: 'me@samsung.net' }],
      read: false,
      markdown: '# Hello',
      bodyHtml: '<p>Hello</p>'
    })
    expect(mail.attachments[0]).toMatchObject({
      index: 0,
      fileName: 'report.pdf',
      fileSize: 1024,
      filePath: '/ML/m/20261228/r1',
      attachType: 'server',
      pathEcpt: true
    })
  })

  it('unwraps headers resultMap and origin resultStr envelopes', async () => {
    const { api, requests } = createMockApi(async url => {
      if (url.includes('/mails/headers/read')) {
        return { success: true, resultMap: { 'Message-ID': ['<x@y>'], From: ['Alice <a@b.com>'] } }
      }
      if (url.includes('/mails/origin/read')) {
        return { success: true, resultStr: 'From: alice@samsung.net\r\nSubject: Hi\r\n' }
      }
      return {}
    })
    const headers = await api.readMailHeaders({ folder: 'INBOX', mailSeq: 42 })
    expect(requests[0].url).toContain('/mails/headers/read?folderID=1&mailSeq=42')
    expect(headers).toEqual({ 'Message-ID': ['<x@y>'], From: ['Alice <a@b.com>'] })
    const origin = await api.readMailOrigin({ folder: 'INBOX', mailSeq: 42 })
    expect(requests[1].url).toContain('/mails/origin/read?folderID=1&mailSeq=42')
    expect(origin).toBe('From: alice@samsung.net\r\nSubject: Hi\r\n')
  })

  it('maps HTTP 403 CO403 and API auth error codes to a re-login error', async () => {
    const { api } = createMockApi(async () => jsonResponse({ errorCode: 'CO403', errorMessage: 'usertoken is null' }, 403))
    await expect(api.userInfo()).rejects.toBeInstanceOf(KnoxAuthError)
    await expect(api.userInfo()).rejects.toMatchObject({ code: 'KNOX_AUTH_REQUIRED', needsLogin: true })

    const { api: api200 } = createMockApi(async () => jsonResponse({ errorCode: 'CO403', errorMessage: 'usertoken is null' }, 200))
    await expect(api200.userInfo()).rejects.toMatchObject({ code: 'KNOX_AUTH_REQUIRED' })

    const { api: apiError } = createMockApi(async () => jsonResponse({ errorCode: 'ML545', errorMessage: 'Invalid recipient' }, 200))
    await expect(apiError.listFolders()).rejects.toBeInstanceOf(KnoxApiError)
    await expect(apiError.listFolders()).rejects.toMatchObject({ upstreamCode: 'ML545' })
  })

  it('normalizes userInfoJson resource fields', () => {
    const info = normalizeUserInfoPayload({
      resourceVOModel: { userID: 'jianping.z', email: 'jianping.z@samsung.net', locale: 'en_US', compID: '001' }
    })
    expect(info).toMatchObject({ userId: 'jianping.z', email: 'jianping.z@samsung.net', locale: 'en_US', compId: '001' })
  })

  it('sends a new mail with compose defaults, plain-text HTML and uploaded attachments', async () => {
    const composeResponse = {
      userProfile: { emailAddr: 'me@samsung.net', userId: 'me', dcomp: 'D' },
      domainModel: {
        common: { subject: 'Composed', fromModule: 'Mail' },
        mail: { contentType: 'MIME', originalFolderID: 0, originalMailSeq: 0, preFolderID: 0, preMailSeq: 0, processCode: 'NONE', drmOption: {} },
        recipients: [],
        contents: { contents: '<p>default</p>', type: 'html' },
        attachments: []
      },
      viewModel: {}
    }
    const { api, requests } = createMockApi(async url => {
      if (url.includes('/mails/editor/compose')) return composeResponse
      if (url.includes('/mail/attach/servlet/fileUpload')) {
        return jsonResponse({ status: 200, body: [{ fileName: 'note.txt', size: 3, savName: '/ML/m/20261229/up1', attachType: 'attach' }] })
      }
      if (url.includes('/mails/send')) return { mailID: '9001', resultStr: 'OK' }
      throw new Error(`unexpected ${url}`)
    })
    const result = await api.sendMail({
      to: 'Alice <alice@samsung.net>, bob@samsung.net',
      cc: 'carol@samsung.net',
      subject: 'Test subject',
      body: 'line1\nline2',
      attachments: [{ bytes: Buffer.from('abc'), fileName: 'note.txt' }]
    })
    expect(requests[0].url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/editor/compose?composeType=ETC')
    expect(requests[0].method).toBe('POST')
    const upload = requests[1]
    expect(upload.url).toBe('https://kor3.samsung.net/mail/attach/servlet/fileUpload')
    expect(upload.multipart.fields).toMatchObject({
      container: 'attach.shared.dir',
      user: 'default',
      destKind: 'attach',
      fileName: 'note.txt',
      filePath: expect.stringMatching(/^\/ML\/m\/\d{8}$/u)
    })
    expect(upload.multipart.files[0]).toMatchObject({ field: 'files[]', fileName: 'note.txt', mimeType: 'text/plain' })
    const sendRequest = requests[2]
    expect(sendRequest.url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/send')
    const body = jsonBody(sendRequest)
    expect(body).toMatchObject({
      subject: 'Test subject',
      docSecuType: 'PERSONAL',
      contentType: 'MIME',
      fromModule: 'Mail',
      from: { email: 'me@samsung.net', userID: 'me', sendrIndiVal: 'me<me@samsung.net>' },
      recipients: [
        { email: 'alice@samsung.net', recipientType: 'TO', displayName: 'Alice' },
        { email: 'bob@samsung.net', recipientType: 'TO' },
        { email: 'carol@samsung.net', recipientType: 'CC' }
      ],
      attachs: [{ filePath: '/ML/m/20261229/up1', fileName: 'note.txt', index: 0, fileSize: 3, attachType: 'attach', pathEcpt: '' }]
    })
    expect(body.contentText).toContain('line1<br>line2')
    expect(result.response).toEqual({ mailID: '9001', resultStr: 'OK' })
  })

  it('derives the sender from the real compose viewModel and top-level userId', async () => {
    const composeResponse = {
      userId: 'jianping.z',
      domainModel: {
        common: null,
        mail: { contentType: 'MIME', originalFolderID: 0, originalMailSeq: 0, preFolderID: 0, preMailSeq: 0, processCode: 'NONE', topMailID: null, originalMessageID: null, drmOption: {} },
        recipients: null,
        contents: null,
        attachments: null
      },
      viewModel: {
        mailPolicy: {
          usingDomains: [{ type: 'MAIN_ADDRESS', address: 'jianping.z@cheilpengtai.com' }],
          defaultUseSendEmail: '',
          senderEmailAddress: null
        }
      }
    }
    const { api, requests } = createMockApi(async url => {
      if (url.includes('/mails/editor/compose')) return composeResponse
      if (url.includes('/mails/send')) return { mailID: '9004', resultStr: 'OK' }
      throw new Error(`unexpected ${url}`)
    })
    await api.sendMail({ to: 'jianping.z@cheilpengtai.com', subject: 'Test', body: 'Hello' })
    expect(requests.some(request => request.url.includes('/menu/userInfoJson'))).toBe(false)
    const body = jsonBody(requests.at(-1))
    expect(body).toMatchObject({
      subject: 'Test',
      contentType: 'MIME',
      docSecuType: 'PERSONAL',
      from: {
        email: 'jianping.z@cheilpengtai.com',
        userID: 'jianping.z',
        sendrIndiVal: 'jianping.z<jianping.z@cheilpengtai.com>'
      },
      recipients: [{ email: 'jianping.z@cheilpengtai.com', recipientType: 'TO' }]
    })
    expect(body.fromModule).toBeUndefined()
  })

  it('replies to sender (or all recipients) without including the current user', async () => {
    const { api, requests } = createMockApi(async url => {
      if (url.includes('/mails/read')) {
        return {
          folderID: 1,
          mailSeq: 42,
          subject: 'Original',
          from: { name: 'Boss', email: 'boss@samsung.net' },
          toRecipients: [{ email: 'me@samsung.net' }, { email: 'peer@samsung.net' }],
          ccRecipients: [{ email: 'cc@samsung.net' }]
        }
      }
      if (url.includes('/mails/editor/compose')) {
        return { userProfile: { emailAddr: 'me@samsung.net', userId: 'me' }, domainModel: { common: { subject: 'Re: Original' }, mail: {}, contents: { contents: '<p>quoted</p>' }, recipients: [] } }
      }
      if (url.includes('/mails/reply/send')) return { mailID: '9002' }
      throw new Error(`unexpected ${url}`)
    })
    await api.replyMail({ folder: 1, mailSeq: 42, body: 'Thanks', replyAll: true, myEmail: 'me@samsung.net' })
    expect(requests[1].url).toContain('/mails/editor/compose?')
    expect(requests[1].url).toContain('composeType=REPLY')
    expect(requests[1].url).toContain('folderID=1')
    expect(requests[1].url).toContain('mailSeq=42')
    const body = jsonBody(requests[2])
    expect(requests[2].url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/reply/send')
    expect(body.subject).toBe('Re: Original')
    expect(body.recipients.map(item => item.email)).toEqual(['boss@samsung.net', 'peer@samsung.net', 'cc@samsung.net'])
  })

  it('forwards with the forward endpoint and saves drafts with draft/save', async () => {
    const composeResponse = {
      userProfile: { emailAddr: 'me@samsung.net', userId: 'me' },
      domainModel: {
        common: { subject: 'Fwd: Original' },
        mail: {},
        contents: { contents: '<p>forwarded body</p>' },
        recipients: [],
        attachments: [{ fileName: 'old.pdf', path: '/ML/m/old.pdf', size: 10, attachType: 'attach' }]
      }
    }
    const { api, requests } = createMockApi(async url => {
      if (url.includes('/mails/read')) return { folderID: 1, mailSeq: 5, subject: 'Original', from: { email: 'a@samsung.net' } }
      if (url.includes('/mails/editor/compose')) return composeResponse
      if (url.includes('/mails/forward/send')) return { mailID: '9003' }
      if (url.includes('/mails/draft/save')) return { draftYN: 'Y', folderID: 3, mailSeq: 77 }
      throw new Error(`unexpected ${url}`)
    })
    const forwarded = await api.forwardMail({ folder: 1, mailSeq: 5, to: 'target@samsung.net' })
    expect(requests.some(request => request.url.includes('/mails/forward/send'))).toBe(true)
    const forwardBody = jsonBody(requests.find(request => request.url.includes('/mails/forward/send')))
    expect(forwardBody.contentText).toBe('<p>forwarded body</p>')
    expect(forwardBody.attachs).toEqual([{ filePath: '/ML/m/old.pdf', fileName: 'old.pdf', index: 0, fileSize: 10, attachType: 'attach', pathEcpt: '' }])
    expect(forwarded.response).toEqual({ mailID: '9003' })

    const saved = await api.saveDraft({ to: 'x@samsung.net', subject: 'Draft', body: 'draft body' })
    expect(requests.some(request => request.url.includes('/mails/draft/save'))).toBe(true)
    expect(saved.draft).toEqual({ folderId: 3, mailSeq: 77, draftYN: 'Y' })
  })

  it('builds mutation requests for move, copy, delete, mark, flag, spam and restore', async () => {
    const calls = []
    const { api, requests } = createMockApi(async url => {
      calls.push(url)
      if (url.includes('/mails/read')) return { folderID: 1, mailSeq: 2, fromAddress: 'spam@samsung.net' }
      return { ok: true }
    })
    await api.moveMails([{ folderId: 1, mailSeq: 2 }, { folderId: 1, mailSeq: 3 }], 'TRASH')
    expect(requests.at(-1).url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/keys/move?toFolderID=5')
    expect(jsonBody(requests.at(-1))).toEqual([{ folderID: 1, mailSeq: 2 }, { folderID: 1, mailSeq: 3 }])

    await api.copyMails([{ folderId: 1, mailSeq: 2 }], '101')
    expect(requests.at(-1).url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/keys/copy?toFolderID=101&isMyFolder=true')

    await api.deleteMails([{ folderId: 1, mailSeq: 2 }])
    expect(requests.at(-1).url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/remove')
    await api.deleteMails([{ folderId: 5, mailSeq: 2 }], { permanent: true })
    expect(requests.at(-1).url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/delete')

    await api.markRead([{ folderId: 1, mailSeq: 2 }], false)
    expect(decodeURIComponent(requests.at(-1).url)).toBe('https://kor3.samsung.net/mail/rest/v1/mails/flag/update?flagCode=OPEN&flagOn=false')
    await api.flagImportant([{ folderId: 1, mailSeq: 2 }], true)
    expect(decodeURIComponent(requests.at(-1).url)).toBe('https://kor3.samsung.net/mail/rest/v1/mails/flag/update?flagCode=IMPORTANT&flagOn=true')

    await api.spamMails([{ folderId: 1, mailSeq: 2 }], { report: true })
    expect(requests.at(-1).url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/spam?reportSpam=true')
    expect(jsonBody(requests.at(-1))).toEqual([{ folderID: 1, mailSeq: 2, fromAddress: 'spam@samsung.net' }])

    await api.restoreMails([{ folderId: 5, mailSeq: 2 }], { toFolder: 'INBOX' })
    expect(requests.at(-1).url).toBe('https://kor3.samsung.net/mail/rest/v1/mails/restore?folderID=5&toFolderID=1')
    expect(calls.length).toBeGreaterThan(0)
  })

  it('downloads attachments with the shared attachment servlet query and rejects foreign URLs', async () => {
    const { api, requests } = createMockApi(async (url, init) => {
      if (url.includes('/mails/read')) {
        return {
          folderID: 1,
          mailSeq: 9,
          attaches: [{ index: 0, fileName: 'report.pdf', fileSize: 7, filePath: '/ML/m/20261229/r1', attachType: 'attach' }]
        }
      }
      if (url.includes('/mail/attach/servlet/fileUpload')) {
        return {
          status: 200,
          headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="æŠ¥å‘Š.pdf"' },
          body: Buffer.from('%PDF-1.4')
        }
      }
      throw new Error(`unexpected ${url}`)
    })
    const downloaded = await api.downloadAttachment({ folder: 1, mailSeq: 9, index: 0 })
    const downloadRequest = requests.find(request => request.url.includes('/mail/attach/servlet/fileUpload'))
    expect(downloadRequest.method).toBe('GET')
    expect(downloadRequest.url).toContain('getfile=mail%7C%7C%7C%2FML%2Fm%2F20261229%2Fr1%7Creport.pdf%7Cswift')
    expect(decodeURIComponent(downloadRequest.url)).toBe('https://kor3.samsung.net/mail/attach/servlet/fileUpload?getfile=mail|||/ML/m/20261229/r1|report.pdf|swift&filename=report.pdf')
    expect(downloaded.fileName).toBe('report.pdf')
    expect(downloaded.contentType).toBe('application/pdf')
    expect(downloaded.bytes.toString()).toBe('%PDF-1.4')

    const { api: foreign } = createMockApi(async url => {
      if (url.includes('/mails/read')) {
        return { folderID: 1, mailSeq: 9, attaches: [{ index: 0, fileName: 'x.txt', url: 'https://evil.example/file', filePath: '/ML/x' }] }
      }
      throw new Error('should not request foreign host')
    })
    await expect(foreign.downloadAttachment({ folder: 1, mailSeq: 9, index: 0 })).rejects.toThrow(/不属于 Knox Mail/u)
  })

  it('preserves pathEcpt encoding in real attachment download URLs', async () => {
    const { api, requests } = createMockApi(async url => {
      if (url.includes('/mails/read')) {
        return {
          folderID: 1,
          mailSeq: 49408,
          attaches: [{
            index: 0,
            fileName: '价格单.pdf',
            fileSize: 4,
            filePath: 'Ab%2Bcd%2Fef%3D',
            pathEcpt: true,
            attachType: 'server',
            mailID: 'MID-1'
          }]
        }
      }
      if (url.includes('/mail/attach/servlet/fileUpload')) {
        return { status: 200, headers: { 'content-type': 'application/pdf' }, body: Buffer.from('%PDF') }
      }
      throw new Error(`unexpected ${url}`)
    })
    await api.downloadAttachment({ folder: 1, mailSeq: 49408, index: 0 })
    const request = requests.at(-1)
    const encodedName = encodeURIComponent('价格单.pdf')
    const getfile = encodeURIComponent(`mail|||Ab%2Bcd%2Fef%3D|${encodedName}|swift`)
    expect(request.url).toBe(`https://kor3.samsung.net/mail/attach/servlet/fileUpload?getfile=${getfile}&filename=${encodedName}`)
    expect(request.url).toContain('Ab%252Bcd%252Fef%253D')
  })
})

describe('compose helpers', () => {
  it('parses address lists, escapes plain text and preserves compose recipients', () => {
    expect(parseAddressList('Alice <alice@samsung.net>; bob@samsung.net')).toEqual([
      { email: 'alice@samsung.net', displayName: 'Alice' },
      { email: 'bob@samsung.net', displayName: 'bob@samsung.net' }
    ])
    expect(() => parseAddressList('not-an-email')).toThrow(/邮箱地址格式不正确/u)
    expect(textToHtml('<b>a</b>\nline')).toContain('&lt;b&gt;a&lt;/b&gt;<br>line')

    const payload = buildSendPayload({
      userProfile: { emailAddr: 'me@samsung.net' },
      domainModel: {
        common: { subject: 'Default subject' },
        recipients: [{ email: 'keep@samsung.net', type: { mail: 'TO' }, displayName: 'Keep' }]
      }
    }, { sendType: 'SEND' }, [])
    expect(payload.subject).toBe('Default subject')
    expect(payload.recipients).toEqual([{
      email: 'keep@samsung.net', recipientType: 'TO', bdivCd: '', requireLangDetect: false, directKeyin: true, rcvrName: 'Keep', displayName: 'Keep'
    }])
  })
})
