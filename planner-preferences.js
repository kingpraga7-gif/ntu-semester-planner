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
    compact: { type: 'boolean' },
    blockedTimes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['day','start','end','required'], properties: { day: {type:'string',enum:days}, start:{type:'string'}, end:{type:'string'}, required:{type:'boolean'} } } },
    lunchStart: { type: ['string','null'] }, lunchEnd: { type: ['string','null'] },
    lunchMinutes: { type: ['integer','null'] }, lunchRequired: {type:'boolean'},
    minBreak: {type:['integer','null']}, breakRequired: {type:'boolean'},
    priority: {type:'string',enum:['balanced','fewer-days','late-start','early-finish','compact']}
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
      compact: saved.compact !== false,
      blockedTimes: Array.isArray(saved.blockedTimes) ? saved.blockedTimes.map(x=>({...x})) : [],
      lunchStart: saved.lunchStart || null, lunchEnd: saved.lunchEnd || null,
      lunchMinutes: saved.lunchMinutes ?? null, lunchRequired: saved.lunchRequired === true,
      minBreak: saved.minBreak ?? null, breakRequired: saved.breakRequired === true,
      priority: properties.priority.enum.includes(saved.priority) ? saved.priority : 'balanced'
    };
  }
  function validate(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).some(key => !Object.hasOwn(properties, key))) return 'The preferences are not in a supported format.';
    if (!Array.isArray(p.allowedDays) || !p.allowedDays.length || p.allowedDays.length > 7 || p.allowedDays.some(day => !days.includes(day)) || new Set(p.allowedDays).size !== p.allowedDays.length) return 'Choose at least one class day.';
    for (const key of ['daysRequired', 'hoursRequired', 'maxDaysRequired', 'tutorialRequired', 'compact','lunchRequired','breakRequired']) {
      if (typeof p[key] !== 'boolean') return 'Choose whether each rule is required or flexible.';
    }
    for (const key of ['earliest', 'latest','lunchStart','lunchEnd']) {
      if (p[key] !== null && (typeof p[key] !== 'string' || !timePattern.test(p[key]))) return 'Use valid class times.';
    }
    if (p.earliest && p.latest && p.earliest >= p.latest) return 'Latest finish must be after earliest start.';
    if (p.maxDays !== null && (!Number.isInteger(p.maxDays) || p.maxDays < 1 || p.maxDays > 7)) return 'Choose between one and seven class days.';
    if (!properties.tutorialOrder.enum.includes(p.tutorialOrder)) return 'Choose how tutorials should follow lectures.';
    if (!Array.isArray(p.blockedTimes) || p.blockedTimes.length > 21 || p.blockedTimes.some(b=>!b || Object.keys(b).length!==4 || !days.includes(b.day) || !timePattern.test(b.start||'') || !timePattern.test(b.end||'') || b.start>=b.end || typeof b.required!=='boolean')) return 'Blocked times need a day and valid start/end.';
    const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
    if(p.lunchMinutes!==null && (!Number.isInteger(p.lunchMinutes)||p.lunchMinutes<5||p.lunchMinutes>180||!p.lunchStart||!p.lunchEnd||mins(p.lunchEnd)-mins(p.lunchStart)<p.lunchMinutes)) return 'Set a valid lunch window and duration (5–180 minutes).';
    if(p.minBreak!==null && (!Number.isInteger(p.minBreak)||p.minBreak<0||p.minBreak>180)) return 'Set a break between 0 and 180 minutes.';
    if(!properties.priority.enum.includes(p.priority)) return 'Choose a ranking priority.';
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

