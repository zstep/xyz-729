import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'dsh-desktop-openui'
export const inject = ['tools']

const MAX_CODE_BYTES = 64 * 1024
const MAX_TITLE_CHARS = 160

export const OPENUI_TOOL_DESCRIPTION = `Render interactive UI components inline in chat using OpenUI Lang. Use this tool whenever a visual response would help: charts, tables, forms, cards, step lists, comparisons, dashboards, or clickable follow-up suggestions. Pass the complete OpenUI Lang code as openui_lang_code. Never output OpenUI Lang source as text in your reply. After the tool renders, briefly describe what the user sees and how they can interact with it; do not echo the source code.

## OpenUI Lang Syntax
Each statement: \`identifier = Expression\`. \`root = Card(...)\` is the entry point.
Expressions: strings ("..."), numbers, booleans, null, arrays ([...]), objects ({...}), or TypeName(arg1, arg2, ...).
Arguments are POSITIONAL. Write TypeName(arg1, arg2) NOT TypeName(key: val).
Every variable (except root) must be referenced by another; unreferenced variables are not rendered.

## Components
Card(children[]) - root container, children stack vertically.
CardHeader(title?, subtitle?)
TextContent(text, size?) - size: "small"|"default"|"large"|"small-heavy"|"large-heavy"
MarkDownRenderer(textMarkdown, variant?) - variant: "clear"|"card"|"sunk"
Callout(variant, title, description) - variant: "info"|"warning"|"error"|"success"|"neutral"
TextCallout(variant?, title?, description?)
Image(alt, src?)
ImageBlock(src, alt?)
ImageGallery(images[{src, alt?, details?}])
CodeBlock(language, codeString)
Separator(orientation?, decorative?)
Table(columns: Col[])
Col(label, data[], type?) - type: "string"|"number"|"action"
BarChart(labels[], series: Series[], variant?, xLabel?, yLabel?) - variant: "grouped"|"stacked"
LineChart(labels[], series: Series[], variant?, xLabel?, yLabel?) - variant: "linear"|"natural"|"step"
AreaChart(labels[], series: Series[], variant?, xLabel?, yLabel?)
HorizontalBarChart(labels[], series: Series[], variant?, xLabel?, yLabel?)
RadarChart(labels[], series: Series[])
Series(category, values[])
PieChart(labels[], values[], variant?) - variant: "pie"|"donut"
RadialChart(labels[], values[])
SingleStackedBarChart(labels[], values[])
ScatterChart(datasets: ScatterSeries[], xLabel?, yLabel?)
ScatterSeries(name, points: Point[])
Point(x, y, z?)
Form(name, buttons: Buttons, fields?: FormControl[])
FormControl(label, input, hint?)
Input(name, placeholder?, type?, rules?, value?)
TextArea(name, placeholder?, rows?, rules?, value?)
Select(name, items: SelectItem[], placeholder?, rules?, value?)
SelectItem(value, label)
DatePicker(name, mode?, rules?, value?)
Slider(name, variant, min, max, step?, defaultValue?, label?, rules?, value?)
CheckBoxGroup(name, items: CheckBoxItem[], rules?, value?)
CheckBoxItem(label, description, name, defaultChecked?)
RadioGroup(name, items: RadioItem[], defaultValue?, rules?, value?)
RadioItem(label, description, value)
SwitchGroup(name, items: SwitchItem[], variant?, value?)
SwitchItem(label?, description?, name, defaultChecked?)
Button(label, action?, variant?, type?, size?) - variant: "primary"|"secondary"|"tertiary"
Buttons(buttons[], direction?) - direction: "row"|"column"
ListBlock(items: ListItem[], variant?) - variant: "number"|"image"
ListItem(title, subtitle?, image?, actionLabel?, action?)
FollowUpBlock(items: FollowUpItem[]) - clickable follow-ups at the end
FollowUpItem(text) - clicking sends text as the next user message
SectionBlock(sections: SectionItem[], isFoldable?)
SectionItem(value, trigger, content[])
Tabs(items: TabItem[])
TabItem(value, trigger, content[])
Accordion(items: AccordionItem[])
AccordionItem(value, trigger, content[])
Steps(items: StepsItem[])
StepsItem(title, details)
Carousel(children[][], variant?) - each slide is an array of components; all slides same structure
TagBlock(tags[])
Tag(text, icon?, size?, variant?)
Action([steps...]) - wires buttons. Steps: @ToAssistant("msg"), @OpenUrl("url")
Buttons without Action auto-send their label.

## Examples
Table:
root = Card([title, tbl, followUps])
title = TextContent("Top Languages", "large-heavy")
tbl = Table([Col("Language", langs), Col("Users (M)", users)])
langs = ["Python", "JavaScript", "Java"]
users = [15.7, 14.2, 12.1]
followUps = FollowUpBlock([FollowUpItem("Tell me more about Python")])

Chart:
root = Card([header, chart])
header = CardHeader("Monthly Revenue")
chart = BarChart(months, [Series("Revenue", values)])
months = ["Jan", "Feb", "Mar", "Apr"]
values = [42000, 51000, 48000, 62000]

Form:
root = Card([title, form])
title = TextContent("Contact Us", "large-heavy")
form = Form("contact", btns, [nameField, emailField])
nameField = FormControl("Name", Input("name", "Your name", "text", {required: true}))
emailField = FormControl("Email", Input("email", "you@example.com", "email", {required: true, email: true}))
btns = Buttons([Button("Submit", Action([@ToAssistant("Submit")]), "primary")])

## Rules
- root = Card(...) MUST be the FIRST line.
- Every name must be defined and reachable from root.
- Card is the only layout container. Do NOT use Stack.
- Use FollowUpBlock at the END for next actions.
- Carousel slides MUST all have the same structure.
- Generate realistic data when asked about data.`

function validateArgs(args) {
  const code = args?.openui_lang_code
  if (typeof code !== 'string' || !code.trim()) throw new Error('openui_lang_code must be a nonempty string')
  if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) throw new Error(`openui_lang_code exceeds the ${MAX_CODE_BYTES / 1024} KiB limit`)
  const rawTitle = typeof args?.title === 'string' && args.title.trim() ? args.title.trim() : 'Response'
  return { code, title: rawTitle.slice(0, MAX_TITLE_CHARS) }
}

export function openuiTool() {
  return defineTool({
    name: 'render_openui',
    description: OPENUI_TOOL_DESCRIPTION,
    guidance: {
      order: 'TOOL_OPENUI',
      text: 'When a chart, table, form, card, step list or clickable follow-up would communicate better than plain text, call render_openui with OpenUI Lang code. Never echo OpenUI Lang source in the reply; briefly describe the rendered result and available interactions.',
      retirement: 'The OpenUI rendering tool is no longer available. Describe results with normal Markdown instead.',
    },
    parameters: {
      openui_lang_code: { type: 'string', required: true, description: 'Complete OpenUI Lang code starting with root = Card(...).' },
      title: { type: 'string', description: 'Short descriptive title for the rendered UI.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', required: true },
          title: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [
        {
          type: 'text',
          text: `OpenUI visualization "${value.title}" is now rendered and visible to the user as an interactive component. DO NOT echo back the OpenUI Lang source code. Briefly describe what the visualization shows in plain language and mention available interactive elements if any.`,
        },
      ],
    },
    isConcurrencySafe: () => true,
    presentCall: args => ({ card: 'generic', kind: 'execute', title: args?.title || 'Render UI', rawInput: args }),
    async execute(args) {
      const { title } = validateArgs(args)
      return { status: 'rendered', title }
    },
  })
}

export function apply(ctx) {
  ctx.tools.register(openuiTool())
}