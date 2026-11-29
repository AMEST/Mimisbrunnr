const assert = require('node:assert/strict')
const { test } = require('node:test')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')

const source = readFileSync(join(__dirname, '../src/services/scriptRunner.js'), 'utf8')
  .replace(/^import .*;$/m, '')
  .replace(/^export /gm, '')
const runScriptElements = new Function('getPluginApi', source + '\nreturn runScriptElements;')(() => null)

function script(label, attributes = {}) {
  return {
    tagName: 'SCRIPT',
    textContent: `MimisbrunnrPluginApi.calls.push(${JSON.stringify(label)});`,
    hasAttribute: name => Object.hasOwn(attributes, name),
    getAttribute: name => attributes[name] ?? null
  }
}

test('Should_RunClassicScriptsInOrder_WhenRenderingAMacro', () => {
  const api = { calls: [] }
  const container = {
    children: [
      script('shared'),
      script('explicit', { type: ' Text/JavaScript ' }),
      script('empty type', { type: '' }),
      script('legacy MIME type', { type: 'application/x-javascript' }),
      script('legacy language', { language: 'JavaScript' })
    ]
  }

  runScriptElements(container, api)

  assert.deepEqual(api.calls, ['shared', 'explicit', 'empty type', 'legacy MIME type', 'legacy language'])
})

test('Should_SkipNonClassicExternalAndNestedScripts_WhenRenderingAMacro', () => {
  const api = { calls: [] }
  const nested = script('nested')
  const children = [
    { tagName: 'DIV', children: [nested] },
    script('external', { src: '/plugin.js' }),
    script('module', { type: 'module' }),
    script('JSON data', { type: 'application/json' }),
    script('template', { type: 'text/x-template' }),
    script('non-JavaScript language', { language: 'other' }),
    script('inline')
  ]
  const container = { children, querySelectorAll: () => [...children.slice(1), nested] }

  runScriptElements(container, api)

  assert.deepEqual(api.calls, ['inline'])
})
