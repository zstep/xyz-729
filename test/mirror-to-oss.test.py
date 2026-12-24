"""Run with python3 -I test/mirror-to-oss.test.py; no cloud access required."""
import base64
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

# Stub the SDK at the boundary; production code is exercised with an in-memory S3.
boto3 = types.ModuleType('boto3')
config = types.ModuleType('botocore.config')
config.Config = lambda **kwargs: kwargs
with patch.dict(sys.modules, {'boto3': boto3, 'botocore': types.ModuleType('botocore'), 'botocore.config': config}):
    spec = importlib.util.spec_from_file_location('mirror', Path(__file__).resolve().parents[1] / 'scripts/mirror-to-oss.py')
    mirror = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mirror)


class FakeS3:
    def __init__(self, corrupt=False, corrupt_keys=()):
        self.objects = {}
        self.catalog = None
        self.corrupt = corrupt
        self.corrupt_keys = set(corrupt_keys)

    def upload_file(self, source, bucket, key, ExtraArgs):
        self.objects[key] = Path(source).read_bytes()

    def get_object(self, **kwargs):
        value = self.objects[kwargs['Key']]
        if self.corrupt or kwargs['Key'] in self.corrupt_keys:
            value += b'corruption'
        return {'Body': io.BytesIO(value)}

    def put_object(self, **kwargs):
        key = kwargs['Key']
        body = kwargs['Body']
        self.objects[key] = body
        if key.endswith('/catalog.json'):
            self.catalog = json.loads(body)


class MirrorTests(unittest.TestCase):
    def run_mirror(self, directory, client, version='0.13.2', extra_args=(), build_id='123-1'):
        env = {name: 'fixture' for name in ['S3_ENDPOINT_URL', 'S3_REGION_NAME', 'S3_BUCKET_NAME', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']}
        argv = ['mirror', '--directory', directory, '--version', version, '--source-sha', 'abc123']
        if build_id is not None:
            argv += ['--build-id', build_id]
        argv += list(extra_args)
        with patch.dict(os.environ, env), patch.object(boto3, 'client', return_value=client, create=True), patch.object(sys, 'argv', argv):
            return mirror.main()

    def populate(self, root):
        for filename in mirror.INSTALLERS.values():
            (Path(root) / filename).write_bytes(filename.encode())

    def test_missing_platform_does_not_upload_or_switch_catalog(self):
        with tempfile.TemporaryDirectory() as root:
            client = FakeS3()
            (Path(root) / next(iter(mirror.INSTALLERS.values()))).write_bytes(b'partial')
            self.assertEqual(self.run_mirror(root, client), 1)
            self.assertFalse(client.objects)
            self.assertIsNone(client.catalog)

    def test_bad_uploaded_bytes_never_switch_catalog(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3(corrupt=True)
            with self.assertRaisesRegex(RuntimeError, 'catalog unchanged'):
                self.run_mirror(root, client)
            self.assertIsNone(client.catalog)

    def test_pengbao_revision_uses_short_public_version(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3()
            self.assertEqual(self.run_mirror(root, client, '0.13.2+pengbao.1'), 0)
            self.assertEqual(client.catalog['version'], '0.13.2.1')
            for entry in client.catalog['platforms']:
                self.assertIn('0.13.2.1-123-1-', entry['filename'])
                self.assertNotIn('+', entry['filename'])

    def test_all_three_verified_then_catalog_published(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3()
            self.assertEqual(self.run_mirror(root, client), 0)
            self.assertEqual(client.catalog['version'], '0.13.2')
            self.assertEqual(client.catalog['sourceSha'], 'abc123')
            self.assertEqual(len(client.catalog['platforms']), 3)
            for entry in client.catalog['platforms']:
                self.assertIn('0.13.2-123-1-', entry['filename'])
                self.assertEqual(len(entry['sha256']), 64)
            self.assertNotIn('pengbao/desktop/latest-mac.yml', client.objects)

    def test_signed_release_uploads_mac_update_feed(self):
        with tempfile.TemporaryDirectory() as root:
            prefix = 'pengbao-desktop'
            for suffix in mirror.INSTALLER_SUFFIXES.values():
                (Path(root) / f'{prefix}-{suffix}').write_bytes(f'{prefix}-{suffix}'.encode())
            for suffix in mirror.MAC_ZIP_SUFFIXES.values():
                (Path(root) / f'{prefix}-{suffix}').write_bytes(f'PK-{prefix}-{suffix}'.encode())
            client = FakeS3()
            self.assertEqual(self.run_mirror(root, client, '0.15.1+pengbao.10', ['--artifact-prefix', prefix, '--mac-update-feed'], build_id=None), 0)

            for key in [
                'pengbao/desktop/pengbao-ai-0.15.1.10-mac-arm64.dmg',
                'pengbao/desktop/pengbao-ai-0.15.1.10-mac-x64.dmg',
                'pengbao/desktop/pengbao-ai-0.15.1.10-windows-x64-setup.exe',
                'pengbao/desktop/pengbao-ai-0.15.1.10-mac-arm64.zip',
                'pengbao/desktop/pengbao-ai-0.15.1.10-mac-x64.zip',
                'pengbao/desktop/latest.yml',
                'pengbao/desktop/latest-mac.yml',
                'pengbao/desktop/catalog.json',
            ]:
                self.assertIn(key, client.objects)

            arm64_bytes = (Path(root) / f'{prefix}-mac-arm64.zip').read_bytes()
            x64_bytes = (Path(root) / f'{prefix}-mac-x64.zip').read_bytes()
            arm64_digest = base64.b64encode(hashlib.sha512(arm64_bytes).digest()).decode('ascii')
            x64_digest = base64.b64encode(hashlib.sha512(x64_bytes).digest()).decode('ascii')
            feed = client.objects['pengbao/desktop/latest-mac.yml'].decode('utf-8')
            self.assertIn('version: "0.15.1-pengbao.10"', feed)
            self.assertIn('- url: "pengbao-ai-0.15.1.10-mac-arm64.zip"', feed)
            self.assertIn('- url: "pengbao-ai-0.15.1.10-mac-x64.zip"', feed)
            self.assertIn(f'sha512: "{arm64_digest}"', feed)
            self.assertIn(f'sha512: "{x64_digest}"', feed)
            self.assertIn(f'size: {len(arm64_bytes)}', feed)
            self.assertIn(f'size: {len(x64_bytes)}', feed)
            self.assertIn('path: "pengbao-ai-0.15.1.10-mac-arm64.zip"', feed)
            windows_feed = client.objects['pengbao/desktop/latest.yml'].decode('utf-8')
            self.assertIn('- url: "pengbao-ai-0.15.1.10-windows-x64-setup.exe"', windows_feed)
            self.assertEqual(client.catalog['version'], '0.15.1.10')
            self.assertEqual(len(client.catalog['platforms']), 3)

    def test_mac_update_feed_requires_both_zips_and_verifies_before_catalog(self):
        with tempfile.TemporaryDirectory() as root:
            prefix = 'pengbao-desktop'
            for suffix in mirror.INSTALLER_SUFFIXES.values():
                (Path(root) / f'{prefix}-{suffix}').write_bytes(b'installer')
            (Path(root) / f'{prefix}-mac-arm64.zip').write_bytes(b'PK-arm64')
            client = FakeS3()
            self.assertEqual(self.run_mirror(root, client, '0.15.1+pengbao.10', ['--artifact-prefix', prefix, '--mac-update-feed'], build_id=None), 1)
            self.assertFalse(client.objects)
            self.assertIsNone(client.catalog)

            (Path(root) / f'{prefix}-mac-x64.zip').write_bytes(b'PK-x64')
            corrupt = FakeS3(corrupt_keys={'pengbao/desktop/latest-mac.yml'})
            with self.assertRaisesRegex(RuntimeError, 'catalog unchanged'):
                self.run_mirror(root, corrupt, '0.15.1+pengbao.10', ['--artifact-prefix', prefix, '--mac-update-feed'], build_id=None)
            self.assertIsNone(corrupt.catalog)

    def test_windows_feed_encodes_revision_and_points_at_versioned_installer(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3()
            self.assertEqual(self.run_mirror(root, client, '0.15.1+pengbao.10'), 0)
            windows_name = 'pengbao-ai-0.15.1.10-123-1-windows-x64-setup.exe'
            windows_bytes = (Path(root) / mirror.INSTALLERS['windows-x64']).read_bytes()
            digest = base64.b64encode(hashlib.sha512(windows_bytes).digest()).decode('ascii')
            feed = client.objects['pengbao/desktop/latest.yml'].decode('utf-8')
            self.assertIn('version: "0.15.1-pengbao.10"', feed)
            self.assertIn(f'- url: "{windows_name}"', feed)
            self.assertIn(f'sha512: "{digest}"', feed)
            self.assertIn(f'size: {len(windows_bytes)}', feed)
            self.assertEqual(client.objects['pengbao/desktop/versions.json'], b'{\n  "versions": []\n}\n')
            self.assertEqual(client.catalog['version'], '0.15.1.10')

    def test_corrupt_feed_upload_never_switches_catalog(self):
        with tempfile.TemporaryDirectory() as root:
            self.populate(root)
            client = FakeS3(corrupt_keys={'pengbao/desktop/latest.yml'})
            with self.assertRaisesRegex(RuntimeError, 'catalog unchanged'):
                self.run_mirror(root, client)
            self.assertIsNone(client.catalog)


if __name__ == '__main__':
    unittest.main()
