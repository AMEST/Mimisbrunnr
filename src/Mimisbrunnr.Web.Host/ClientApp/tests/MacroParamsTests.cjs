const assert = require('node:assert/strict')
const { test } = require('node:test')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')

const source = readFileSync(join(__dirname, '../src/services/macroParams.js'), 'utf8')
  .replace(/^export /gm, '')
const { buildParamList, resolveInitialParams, validateMacroParams, serializeMacroParams } = new Function(
  source + '\nreturn { buildParamList, resolveInitialParams, validateMacroParams, serializeMacroParams };'
)()

test('Should_BuildNormalizedDefinitions_WhenMacroUsesParamDefinitions', () => {
  const params = buildParamList({
    paramDefinitions: [
      {
        name: 'title',
        type: 'TEXT',
        label: 'Title',
        help: 'Help',
        rows: 5,
        pattern: '^.+$',
        required: true,
        advanced: true,
        group: 'Main',
        options: ['a', 'b'],
        defaultValue: 'ignored-here'
      },
      { name: '', type: 'text' },
      null
    ],
    params: ['legacy']
  })

  assert.deepEqual(params, [{
    name: 'title',
    type: 'text',
    label: 'Title',
    help: 'Help',
    rows: 5,
    pattern: '^.+$',
    required: true,
    advanced: true,
    group: 'Main',
    options: ['a', 'b']
  }])
})

test('Should_FallbackToLegacyParams_WhenParamDefinitionsAreEmpty', () => {
  const params = buildParamList({ paramDefinitions: [], params: ['title', 'text'] })

  assert.deepEqual(params.map(param => ({ name: param.name, type: param.type, label: param.label })), [
    { name: 'title', type: 'textarea', label: 'title' },
    { name: 'text', type: 'textarea', label: 'text' }
  ])
})

test('Should_ResolveDefaultsWithPrecedence_WhenLoadingMacroParams', () => {
  const definition = {
    paramDefinitions: [
      { name: 'title', defaultValue: 'Schema title' },
      { name: 'legacy' },
      { name: 'mode', defaultValue: 'view' },
      { name: 'missing' }
    ],
    params: ['legacy'],
    defaultValues: {
      legacy: 'Legacy value',
      hidden: 'Legacy hidden',
      title: 'Legacy title'
    }
  }

  const result = resolveInitialParams(
    definition,
    { title: 'Inline title', empty: '' },
    { params: { mode: 'edit', empty: 'Saved empty' } }
  )

  assert.deepEqual(result.params, {
    legacy: 'Legacy value',
    title: 'Inline title',
    mode: 'edit',
    empty: 'Saved empty'
  })
  assert.equal(Object.hasOwn(result.params, 'hidden'), false)
  assert.deepEqual(result.legacyDefaults, definition.defaultValues)
})

test('Should_PreserveExplicitEmptyValue_WhenResolvingDefaults', () => {
  const result = resolveInitialParams({
    paramDefinitions: [{ name: 'caption', defaultValue: 'Default caption' }],
    defaultValues: { caption: 'Legacy caption' }
  }, { caption: '' }, null)

  assert.equal(result.params.caption, '')
})

test('Should_ValidateRequiredPatternAndJsonParams_WhenValidatingMacroParams', () => {
  const params = [
    { name: 'title', label: 'Title', type: 'text', required: true },
    { name: 'code', label: 'Code', type: 'text', pattern: '^[A-Z]{2}$' },
    { name: 'payload', label: 'Payload', type: 'json' }
  ]

  assert.deepEqual(validateMacroParams(params, {}), { code: 'required', param: params[0] })
  assert.deepEqual(validateMacroParams(params, { title: '  ' }), { code: 'required', param: params[0] })
  assert.deepEqual(validateMacroParams(params, { title: 'Ok', code: 'abc' }), { code: 'invalid', param: params[1] })
  assert.deepEqual(validateMacroParams(params, { title: 'Ok', code: 'AB', payload: '{' }), { code: 'invalidJson', param: params[2] })
  assert.equal(validateMacroParams(params, { title: 'Ok', code: 'AB', payload: '{"ok":true}' }), null)
  assert.equal(validateMacroParams(params, { title: 'Ok', code: '', payload: '' }), null)
  assert.deepEqual(validateMacroParams([{ name: 'code', label: 'Code', type: 'text', pattern: '([' }], { code: 'x' }), {
    code: 'invalidPattern',
    param: { name: 'code', label: 'Code', type: 'text', pattern: '([' }
  })
})

test('Should_SerializeValuesToStrings_WhenSavingParams', () => {
  assert.deepEqual(serializeMacroParams({
    text: 'value',
    number: 42,
    boolean: false,
    nothing: null,
    missing: undefined
  }), {
    text: 'value',
    number: '42',
    boolean: 'false',
    nothing: '',
    missing: ''
  })
})
