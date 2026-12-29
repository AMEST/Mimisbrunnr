export function buildParamList(macroDefinition) {
  const definitions = macroDefinition && Array.isArray(macroDefinition.paramDefinitions)
    ? macroDefinition.paramDefinitions
    : [];
  if (definitions.length > 0) {
    return definitions
      .filter(definition => definition && definition.name)
      .map(definition => ({
        name: definition.name,
        type: (definition.type || 'text').toLowerCase(),
        label: definition.label || definition.name,
        help: definition.help || '',
        rows: definition.rows || 3,
        pattern: definition.pattern || '',
        required: !!definition.required,
        advanced: !!definition.advanced,
        group: definition.group || '',
        options: definition.options || []
      }));
  }

  const params = macroDefinition && Array.isArray(macroDefinition.params)
    ? macroDefinition.params
    : [];
  return params.map(name => ({
    name,
    type: 'textarea',
    label: name,
    help: '',
    rows: 3,
    pattern: '',
    required: false,
    advanced: false,
    group: '',
    options: []
  }));
}

export function resolveInitialParams(macroDefinition, parameters, macroState) {
  const schemaDefaults = Object.fromEntries(((macroDefinition && macroDefinition.paramDefinitions) || [])
    .filter(definition => definition && definition.name && definition.defaultValue != null)
    .map(definition => [definition.name, definition.defaultValue]));
  const legacyDefaults = (macroDefinition && macroDefinition.defaultValues) || {};
  const editableNames = new Set(buildParamList(macroDefinition).map(param => param.name));
  const editableDefaults = Object.fromEntries(Object.entries(legacyDefaults)
    .filter(([name]) => editableNames.has(name)));

  return {
    legacyDefaults,
    params: {
      ...editableDefaults,
      ...schemaDefaults,
      ...(parameters || {}),
      ...((macroState && macroState.params) || {})
    }
  };
}

export function validateMacroParams(paramList, params) {
  for (const param of paramList || []) {
    const value = params ? params[param.name] : undefined;
    const isEmpty = value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
    if (param.required && isEmpty) {
      return { code: 'required', param };
    }
    if (!isEmpty && param.pattern) {
      let regex;
      try {
        regex = new RegExp(param.pattern);
      } catch (error) {
        return { code: 'invalidPattern', param };
      }
      if (!regex.test(String(value))) {
        return { code: 'invalid', param };
      }
    }
    if (!isEmpty && param.type === 'json') {
      try {
        JSON.parse(value);
      } catch (error) {
        return { code: 'invalidJson', param };
      }
    }
  }
  return null;
}

export function serializeMacroParams(params) {
  return Object.fromEntries(Object.entries(params || {})
    .map(([name, value]) => [name, String(value ?? '')]));
}
