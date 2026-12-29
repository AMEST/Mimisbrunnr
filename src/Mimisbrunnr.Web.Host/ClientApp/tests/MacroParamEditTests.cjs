const assert = require('node:assert/strict')
const { test } = require('node:test')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')

const componentSource = readFileSync(join(__dirname, '../src/components/pageEditor/MacroParamEdit.vue'), 'utf8')
const scriptSource = componentSource.slice(
  componentSource.indexOf('<script>') + '<script>'.length,
  componentSource.indexOf('</script>')
)
const componentScript = scriptSource
  .replace(/^import\b[\s\S]*?;\r?\n/gm, '')
  .replace('export default', 'return')

const macroParamsSource = readFileSync(join(__dirname, '../src/services/macroParams.js'), 'utf8')
  .replace(/^export /gm, '')
const macroParams = new Function(
  macroParamsSource + '\nreturn { buildParamList, resolveInitialParams, validateMacroParams, serializeMacroParams };'
)()

function loadComponent(dependencies) {
  const factory = new Function(
    'http', 'PluginService', 'showToast', 'setPluginApiContext', 'clearPluginApiContext',
    'runScriptElements', 'buildParamList', 'resolveInitialParams', 'validateMacroParams', 'serializeMacroParams',
    componentScript
  )
  return factory(
    dependencies.http,
    dependencies.PluginService,
    dependencies.showToast,
    dependencies.setPluginApiContext,
    dependencies.clearPluginApiContext,
    dependencies.runScriptElements,
    macroParams.buildParamList,
    macroParams.resolveInitialParams,
    macroParams.validateMacroParams,
    macroParams.serializeMacroParams
  )
}

function flushPromises() {
  return new Promise(resolve => setImmediate(resolve))
}

function createVm(overrides = {}) {
  const emitted = []
  const toasts = []
  const modalCalls = []
  const scriptRuns = []
  const clearedApis = []
  const attachedApis = []
  let lastContext = null

  const deps = {
    http: { get: async () => ({ status: 200, data: [] }) },
    PluginService: {
      getMacroInfo: async () => null,
      getMacroState: async () => null,
      saveMacroState: async () => true
    },
    showToast: (...args) => toasts.push(args),
    setPluginApiContext: context => {
      lastContext = context
      const api = { helpers: {}, context }
      attachedApis.push(api)
      return api
    },
    clearPluginApiContext: api => clearedApis.push(api),
    runScriptElements: (...args) => scriptRuns.push(args),
    ...overrides.deps
  }

  const component = loadComponent(deps)
  const vm = {
    pageId: 'page-id',
    macroIdentifier: 'mm.test.macro',
    macroIdOnPage: 'macro-on-page',
    parameters: overrides.parameters || {},
    macroContent: 'macro content',
    $refs: { customEditor: {} },
    $t: (key, params) => params ? `${key}|${JSON.stringify(params)}` : key,
    $set: (object, key, value) => { object[key] = value },
    $nextTick: callback => callback(),
    $emit: (...args) => emitted.push(args),
    $bvModal: {
      show: id => modalCalls.push(['show', id]),
      hide: id => modalCalls.push(['hide', id])
    },
    $toasts: toasts,
    $emitted: emitted,
    $modalCalls: modalCalls,
    $scriptRuns: scriptRuns,
    $clearedApis: clearedApis,
    $attachedApis: attachedApis,
    $getLastContext: () => lastContext
  }

  const data = component.data()
  for (const key of Object.keys(data)) vm[key] = data[key]
  for (const [name, getter] of Object.entries(component.computed)) {
    Object.defineProperty(vm, name, {
      enumerable: true,
      get: () => getter.call(vm)
    })
  }
  for (const [name, method] of Object.entries(component.methods)) {
    vm[name] = method.bind(vm)
  }

  return { vm, component, deps }
}

test('Should_LoadDefinitionStateDefaultsAndCustomScripts_WhenEditorOpens', async () => {
  const definition = {
    macroIdentifier: 'mm.test.macro',
    sharedCode: 'MimisbrunnrPluginApi.helpers.ready = true;',
    customParamsEditor: '<div>editor</div>',
    storeParamsInDatabase: false,
    paramDefinitions: [
      { name: 'title', type: 'text', required: true, defaultValue: 'Schema title' },
      { name: 'mode', type: 'select', options: ['view', 'edit'], defaultValue: 'view' }
    ],
    defaultValues: {
      title: 'Legacy title',
      hidden: 'Legacy hidden'
    }
  }
  const { vm, deps } = createVm({ parameters: { mode: 'inline', empty: '' } })
  deps.PluginService.getMacroInfo = async () => definition
  deps.PluginService.getMacroState = async () => ({ params: { mode: 'edit' } })

  await vm.onShow()

  assert.deepEqual(vm.currentParams, {
    title: 'Schema title',
    mode: 'edit',
    empty: ''
  })
  const context = vm.$getLastContext()
  assert.equal(context.pageId, 'page-id')
  assert.equal(context.macroId, 'macro-on-page')
  assert.equal(context.macroIdentifier, 'mm.test.macro')
  assert.equal(context.mode, 'edit')
  assert.deepEqual(context.getParams(), {
    title: 'Schema title',
    hidden: 'Legacy hidden',
    mode: 'edit',
    empty: ''
  })
  context.setParam('title', 'Updated')
  assert.equal(vm.currentParams.title, 'Updated')
  assert.equal(vm.$scriptRuns.length, 1)
  assert.equal(vm.$scriptRuns[0][0], vm.$refs.customEditor)
  assert.equal(vm.$scriptRuns[0][1], vm.$attachedApis[0])
})

test('Should_NotOpenEditor_WhenDatabaseMacroStateIsMissing', async () => {
  const { vm, deps } = createVm()
  deps.PluginService.getMacroInfo = async () => ({
    macroIdentifier: 'mm.test.macro',
    storeParamsInDatabase: true,
    paramDefinitions: [{ name: 'title' }]
  })
  deps.PluginService.getMacroState = async () => null

  await vm.onShow()

  assert.equal(vm.currentParams, null)
  assert.equal(vm.$attachedApis.length, 0)
  assert.equal(vm.$scriptRuns.length, 0)
})

test('Should_ValidateRequiredPatternAndJsonParameters_WhenSaving', async () => {
  const { vm } = createVm()
  vm.macroDefinition = {
    storeParamsInDatabase: false,
    paramDefinitions: [
      { name: 'title', label: 'Title', required: true },
      { name: 'code', label: 'Code', pattern: '^[A-Z]+$' },
      { name: 'payload', label: 'Payload', type: 'json' }
    ]
  }
  vm.currentParams = { title: '', code: 'lower', payload: '{' }
  vm.pluginApi = { helpers: {} }

  assert.match(vm.validateParams(), /pageEditor\.macroEditor\.validation\.required/)
  vm.currentParams.title = 'Ready'
  assert.match(vm.validateParams(), /pageEditor\.macroEditor\.validation\.invalid/)
  vm.currentParams.code = 'READY'
  assert.match(vm.validateParams(), /pageEditor\.macroEditor\.validation\.invalidJson/)
  vm.currentParams.payload = '{"ok":true}'
  assert.equal(vm.validateParams(), null)

  vm.currentParams.title = ''
  const saved = await vm.saveParams()
  assert.equal(saved, false)
  assert.equal(vm.$emitted.length, 0)
  assert.equal(vm.$toasts.length, 1)
  assert.match(vm.$toasts[0][0], /pageEditor\.macroEditor\.validation\.required/)
  assert.match(vm.$toasts[0][1], /pageEditor\.macroEditor\.invalidParams/)
  assert.equal(vm.saving, false)
})

test('Should_EmitSerializedParams_WhenSavingStoredInlineMacro', async () => {
  const { vm } = createVm()
  vm.macroDefinition = { storeParamsInDatabase: false, paramDefinitions: [{ name: 'count' }] }
  vm.currentParams = { count: 2, text: 'value' }
  vm.pluginApi = { helpers: {} }

  const saved = await vm.saveParams()

  assert.equal(saved, true)
  assert.deepEqual(vm.$emitted, [[
    'save',
    'macro content',
    { count: '2', text: 'value' },
    'macro-on-page',
    'mm.test.macro'
  ]])
  assert.deepEqual(vm.$modalCalls, [['hide', 'macro-param-edit-modal']])
  assert.equal(vm.saving, false)
})

test('Should_SaveMacroStateInDatabase_WhenMacroUsesStoredParams', async () => {
  const { vm, deps } = createVm()
  const calls = []
  deps.PluginService.saveMacroState = async (...args) => {
    calls.push(args)
    return true
  }
  vm.macroDefinition = { macroIdentifier: 'mm.test.macro', storeParamsInDatabase: true, paramDefinitions: [{ name: 'title' }] }
  vm.currentParams = { title: 'Stored' }
  vm.pluginApi = { helpers: {} }

  const saved = await vm.saveParams()

  assert.equal(saved, true)
  assert.deepEqual(calls, [['page-id', 'mm.test.macro', 'macro-on-page', { title: 'Stored' }]])
  assert.equal(vm.$emitted.length, 0)
  assert.deepEqual(vm.$modalCalls, [['hide', 'macro-param-edit-modal']])
})

test('Should_KeepEditorOpenAndReportError_WhenSavingMacroStateFails', async () => {
  const { vm, deps } = createVm()
  deps.PluginService.saveMacroState = async () => { throw new Error('network') }
  vm.macroDefinition = { storeParamsInDatabase: true, paramDefinitions: [{ name: 'title' }] }
  vm.currentParams = { title: 'Stored' }
  vm.pluginApi = { helpers: {} }
  const originalConsoleError = console.error
  console.error = () => {}
  try {
    const saved = await vm.saveParams()
    assert.equal(saved, false)
  } finally {
    console.error = originalConsoleError
  }
  assert.equal(vm.$toasts.length, 1)
  assert.match(vm.$toasts[0][0], /pageEditor\.macroEditor\.errors\.saveFailed/)
  assert.match(vm.$toasts[0][1], /pageEditor\.macroEditor\.error/)
  assert.equal(vm.$modalCalls.length, 0)
  assert.equal(vm.saving, false)
})

test('Should_LoadAndSelectAttachment_WhenAttachmentPickerIsUsed', async () => {
  const attachments = [{ name: 'photo.png' }, { name: 'notes.txt' }]
  const { vm, deps } = createVm()
  deps.http.get = async (url, options) => {
    assert.equal(url, '/api/attachment/page-id')
    assert.deepEqual(options, { validateStatus: false })
    return { status: 200, data: attachments }
  }

  const picking = vm.openAttachmentPicker()
  assert.equal(vm.attachmentPickerLoading, true)
  assert.equal(vm.attachmentPickerItems.length, 0)
  await flushPromises()
  assert.equal(vm.attachmentPickerLoading, false)
  assert.deepEqual(vm.attachmentPickerItems, attachments)
  assert.deepEqual(vm.$modalCalls[0], ['show', 'macro-attachment-picker'])

  vm.chooseAttachment({ name: 'photo.png' })
  assert.equal(await picking, 'photo.png')
  assert.deepEqual(vm.$modalCalls[1], ['hide', 'macro-attachment-picker'])
})

test('Should_ResolveNull_WhenAttachmentPickerIsCancelledOrHidden', async () => {
  const { vm } = createVm()
  const cancelled = vm.openAttachmentPicker()
  await flushPromises()
  vm.cancelAttachmentPicker()
  assert.equal(await cancelled, null)

  const hidden = vm.openAttachmentPicker()
  vm.onPickerHidden()
  assert.equal(await hidden, null)
})

test('Should_ReportAttachmentLoadingError_WhenHttpRequestReturnsErrorStatus', async () => {
  const { vm, deps } = createVm()
  deps.http.get = async () => ({ status: 500, data: null })

  const picking = vm.openAttachmentPicker()
  await flushPromises()

  assert.equal(vm.attachmentPickerLoading, false)
  assert.match(vm.$toasts[0][0], /pageEditor\.macroEditor\.attachmentPicker\.loadHttpError/)
  assert.match(vm.$toasts[0][0], /500/)
  assert.match(vm.$toasts[0][1], /pageEditor\.macroEditor\.error/)
  vm.cancelAttachmentPicker()
  await picking
})

test('Should_SetSelectedAttachmentParam_WhenPickingAttachmentForField', async () => {
  const { vm } = createVm()
  const setCalls = []
  vm.pluginApi = {
    openAttachmentPicker: async () => 'photo.png',
    setParam: (name, value) => setCalls.push([name, value])
  }

  await vm.pickAttachmentFor('file')
  assert.deepEqual(setCalls, [['file', 'photo.png']])

  vm.pluginApi.openAttachmentPicker = async () => null
  await vm.pickAttachmentFor('file')
  assert.deepEqual(setCalls, [['file', 'photo.png']])
})
