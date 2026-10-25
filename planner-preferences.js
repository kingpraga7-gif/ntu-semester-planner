(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlannerPreferences = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  const properties = {
    allowedDays: { type: 'array', items: { type: 'string', enum: days } },
    daysRequired: { type: 'boolean' },
    earliest: { type: ['string', 'null'] },
    latest: { type: ['string', 'null'] },
    hoursRequired: { type: 'boolean' },
    maxDays: { type: ['integer', 'null'] },
    maxDaysRequired: { type: 'boolean' },
    tutorialOrder: { type: 'string', enum: ['none', 'same-day', 'same-week'] },
    tutorialRequired: { type: 'boolean' },
    compact: { type: 'boolean' }
  };
  const schema = { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
  const resultSchema = {
    type: 'object', additionalProperties: false,
    required: ['preferences', 'clarifications', 'unsupported'],
    properties: {
      preferences: schema,
      clarifications: { type: 'array', items: { type: 'string' } },
      unsupported: { type: 'array', items: { type: 'string' } }
    }
  };
  function defaults(saved = {}) {
    return {
      allowedDays: Array.isArray(saved.allowedDays) ? [...saved.allowedDays] : days.filter(day => day !== saved.freeDay),
      daysRequired: saved.daysRequired === true,
      earliest: saved.earliest || null, latest: saved.latest || null,
      hoursRequired: saved.hoursRequired === true,
      maxDays: Number.isInteger(saved.maxDays) ? saved.maxDays : null,
      maxDaysRequired: saved.maxDaysRequired === true,
      tutorialOrder: ['same-day', 'same-week'].includes(saved.tutorialOrder) ? saved.tutorialOrder : 'none',
      tutorialRequired: saved.tutorialRequired === true,
      compact: saved.compact !== false
    };
  }
  function validate(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).some(key => !Object.hasOwn(properties, key))) return 'The preferences are not in a supported format.';
    if (!Array.isArray(p.allowedDays) || !p.allowedDays.length || p.allowedDays.length > 7 || p.allowedDays.some(day => !days.includes(day)) || new Set(p.allowedDays).size !== p.allowedDays.length) return 'Choose at least one class day.';
    for (const key of ['daysRequired', 'hoursRequired', 'maxDaysRequired', 'tutorialRequired', 'compact']) {
      if (typeof p[key] !== 'boolean') return 'Choose whether each rule is required or flexible.';
    }
    for (const key of ['earliest', 'latest']) {
      if (p[key] !== null && (typeof p[key] !== 'string' || !timePattern.test(p[key]))) return 'Use valid class times.';
    }
    if (p.earliest && p.latest && p.earliest >= p.latest) return 'Latest finish must be after earliest start.';
    if (p.maxDays !== null && (!Number.isInteger(p.maxDays) || p.maxDays < 1 || p.maxDays > 7)) return 'Choose between one and seven class days.';
    if (!properties.tutorialOrder.enum.includes(p.tutorialOrder)) return 'Choose how tutorials should follow lectures.';
    return '';
  }
  function validateResult(result) {
    if (!result || Object.keys(result).some(key => !['preferences', 'clarifications', 'unsupported'].includes(key))) return 'Invalid AI response.';
    const error = validate(result.preferences);
    if (error) return error;
    for (const key of ['clarifications', 'unsupported']) {
      if (!Array.isArray(result[key]) || result[key].length > 10 || result[key].some(item => typeof item !== 'string' || item.length > 500)) return 'Invalid AI notes.';
    }
    return '';
  }
  return { days, schema, resultSchema, defaults, validate, validateResult, timePattern };
});
