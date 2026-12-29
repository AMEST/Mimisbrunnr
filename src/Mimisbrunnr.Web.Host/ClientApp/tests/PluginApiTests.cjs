const assert = require('node:assert/strict')
const { test } = require('node:test')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')

const apiSource = readFileSync(join(__dirname, '../src/services/pluginApi.js'), 'utf8')
  .replace(/^import .*;$/gm, '')
  .replace(/^export /gm, '')

const translationSource = readFileSync(join(__dirname, '../src/services/translations.js'), 'utf8')
  .replace(/^import .*;$/gm, '')
  .replace(/^export /gm, '')

function loadPluginApi({
  showToast = () => {},
  translate = (key, params) => params ? `${key}:${JSON.stringify(params)}` : key,
  getLocale = () => 'en',
  document = undefined,
  window = undefined
} = {}) {
  const factory = new Function(
    'showToast', 'translate', 'getLocale', 'document', 'window',
    apiSource + '\nreturn { createPluginApi, getPluginApi, installPluginApi, registerRenderPluginApi, unregisterRenderPluginApi, withPluginApi, setPluginApiContext, clearPluginApiContext };'
  )
  return factory(showToast, translate, getLocale, document, window)
}

function createTranslations(window) {
  const messages = require('../src/assets/lang.json')
  const factory = new Function(
    'messages', 'window',
    translationSource + '\nreturn { normalizeLocale, getLocale, setLocale, translate };'
  )
  return factory(messages, window)
}

function createDocumentHarness() {
  const listeners = []
  return {
    listeners,
    document: {
      addEventListener(type, handler, capture) {
        listeners.push({ type, handler, capture: !!capture })
      }
    },
    handler(type, capture) {
      return listeners.find(listener => listener.type === type && listener.capture === capture)?.handler
    }
  }
}

test('Should_ExposeContextParamsAndListeners_WhenPluginApiHasContext', () => {
  const { createPluginApi } = loadPluginApi()
  let params = { title: 'Hello' }
  const api = createPluginApi({
    pageId: 'page',
    macroId: 'macro-on-page',
    macroIdentifier: 'mm.test',
    mode: 'edit',
    getParams: () => params,
    setParam: (name, value) => { params = { ...params, [name]: value } }
  })

  assert.deepEqual(api.getParams(), { title: 'Hello' })
  assert.equal(api.getParam('title'), 'Hello')
  assert.deepEqual(api.getContext(), {
    pageId: 'page',
    macroId: 'macro-on-page',
    macroIdentifier: 'mm.test',
    mode: 'edit'
  })

  const notifications = []
  const unsubscribe = api.onParamsChanged(() => notifications.push(api.getParam('title')))
  assert.equal(api.setParam('title', 'Changed'), true)
  assert.equal(api.getParams().title, 'Changed')
  assert.deepEqual(notifications, ['Changed'])
  assert.equal(api.setParam('title', 'Changed'), true)
  assert.deepEqual(notifications, ['Changed'])

  unsubscribe()
  api.setParam('title', 'Again')
  assert.deepEqual(notifications, ['Changed'])
})

test('Should_ReturnSafeDefaults_WhenPluginApiHasNoContext', async () => {
  const openCalls = []
  const { createPluginApi } = loadPluginApi({
    window: { open: (...args) => openCalls.push(args) }
  })
  const api = createPluginApi()

  assert.deepEqual(api.getParams(), {})
  assert.equal(api.getParam('name'), undefined)
  assert.equal(api.setParam('name', 'value'), false)
  assert.equal(api.getContext(), null)
  assert.equal(await api.save(), false)
  assert.equal(await api.openAttachmentPicker(), null)
  assert.equal(await api.openEditor({ url: 'javascript:alert(1)' }), false)
  assert.equal(await api.openEditor({ url: 'https://example.test' }), true)
  assert.deepEqual(openCalls, [['https://example.test', '_blank', 'noopener']])
  assert.equal(api.onParamsChanged(() => {})(), undefined)
})

test('Should_ExposeTranslationHelpers_WhenPluginApiIsCreated', () => {
  const { createPluginApi } = loadPluginApi({
    translate: (key, params) => `translated:${key}:${params?.name || ''}`,
    getLocale: () => 'ru'
  })
  const api = createPluginApi()

  assert.equal(api.t('messages.key', { name: 'value' }), 'translated:messages.key:value')
  assert.equal(api.getLocale(), 'ru')
})

test('Should_UseTranslationMessagesAndLocale_WhenTranslating', () => {
  const storage = { lang: 'en' }
  const window = { localStorage: storage }
  const { translate, getLocale, setLocale, normalizeLocale } = createTranslations(window)

  assert.equal(getLocale(), 'en')
  assert.equal(translate('pageEditor.macroEditor.cancel'), 'Cancel')
  assert.equal(translate('pageEditor.macroEditor.validation.required', { label: 'Title' }), 'Title is required')
  assert.equal(translate('plugins.default.attachmentViewer.viewer.download'), 'Download')

  setLocale('ru')
  assert.equal(getLocale(), 'ru')
  assert.equal(translate('pageEditor.macroEditor.cancel'), 'Отмена')
  assert.equal(translate('plugins.default.attachmentViewer.viewer.download'), 'Скачать')
  assert.equal(translate('plugins.default.attachmentViewer.viewer.loadFailedTitle'), 'Не удалось загрузить вложение')

  assert.equal(normalizeLocale('ru-RU'), 'ru')
  assert.equal(normalizeLocale('unknown'), 'en')
  assert.equal(translate('missing.key'), 'missing.key')
})

test('Should_RestorePreviousApi_WhenUsingWithPluginApiAndEditorContext', () => {
  const { createPluginApi, getPluginApi, withPluginApi, setPluginApiContext, clearPluginApiContext } = loadPluginApi()
  const renderApi = createPluginApi({ pageId: 'page', macroId: 'render-macro', mode: 'render' })

  assert.equal(getPluginApi().getContext(), null)
  const editorApi = setPluginApiContext({ pageId: 'page', macroId: 'edit-macro', mode: 'edit' })
  assert.equal(getPluginApi(), editorApi)

  withPluginApi(renderApi, () => {
    assert.equal(getPluginApi(), renderApi)
    assert.equal(getPluginApi().getContext().macroId, 'render-macro')
  })

  assert.equal(getPluginApi(), editorApi)
  clearPluginApiContext(editorApi)
  assert.equal(getPluginApi().getContext(), null)
})

test('Should_RouteRenderModeNonBubblingAndAdditionalEvents_WhenInlineHandlersUseThem', async () => {
  const documentHarness = createDocumentHarness()
  const window = {}
  const {
    createPluginApi,
    getPluginApi,
    installPluginApi,
    registerRenderPluginApi
  } = loadPluginApi({ document: documentHarness.document, window })

  installPluginApi()
  const macro = { parentElement: null }
  const child = { parentElement: macro, parentNode: macro }
  let params = {}
  const api = createPluginApi({
    pageId: 'page',
    macroId: 'macro-a',
    mode: 'render',
    getParams: () => params,
    setParam: (name, value) => { params = { ...params, [name]: value } }
  })
  registerRenderPluginApi(macro, api)

  const mouseenterCapture = documentHarness.handler('mouseenter', true)
  const dropCapture = documentHarness.handler('drop', true)
  assert.equal(typeof mouseenterCapture, 'function')
  assert.equal(typeof dropCapture, 'function')

  const mouseenterEvent = { target: child }
  mouseenterCapture(mouseenterEvent)
  assert.equal(getPluginApi().getContext().macroId, 'macro-a')
  // Capture the API reference before asynchronous work; it must remain usable after routing ends.
  const capturedApi = getPluginApi()
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(getPluginApi().getContext(), null)
  assert.equal(capturedApi.getContext().macroId, 'macro-a')
  assert.equal(capturedApi.setParam('file', 'notes.txt'), true)
  assert.equal(capturedApi.getParam('file'), 'notes.txt')

  const dropEvent = { target: child }
  dropCapture(dropEvent)
  assert.equal(getPluginApi().getContext().macroId, 'macro-a')
  documentHarness.handler('drop', false)(dropEvent)
  assert.equal(getPluginApi().getContext(), null)
})

test('Should_RouteRenderModeInlineEventsToMatchingMacro_WhenMultipleMacrosAreRegistered', async () => {
  const documentHarness = createDocumentHarness()
  const window = {}
  const {
    createPluginApi,
    getPluginApi,
    installPluginApi,
    registerRenderPluginApi
  } = loadPluginApi({ document: documentHarness.document, window })

  installPluginApi()
  const macroA = { parentElement: null }
  const macroB = { parentElement: null }
  const childA = { parentElement: macroA, parentNode: macroA }
  const childB = { parentElement: macroB, parentNode: macroB }
  const apiA = createPluginApi({ pageId: 'page', macroId: 'macro-a', mode: 'render' })
  const apiB = createPluginApi({ pageId: 'page', macroId: 'macro-b', mode: 'render' })
  registerRenderPluginApi(macroA, apiA)
  registerRenderPluginApi(macroB, apiB)

  const capture = documentHarness.handler('click', true)
  const bubble = documentHarness.handler('click', false)
  assert.equal(typeof capture, 'function')
  assert.equal(typeof bubble, 'function')

  const eventA = { target: childA }
  capture(eventA)
  assert.equal(window.MimisbrunnrPluginApi.getContext().macroId, 'macro-a')
  bubble(eventA)
  assert.equal(window.MimisbrunnrPluginApi.getContext(), null)

  const eventB = { target: childB }
  capture(eventB)
  assert.equal(getPluginApi().getContext().macroId, 'macro-b')
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(getPluginApi().getContext(), null)
})
