const routePolicies = {
  retrieve_profile: { route: 'local', handler: 'profile', approval: false },
  update_profile: { route: 'local', handler: 'profile', approval: false },
  create_reminder: { route: 'local', handler: 'day', approval: false },
  summarize_email: { route: 'tool', handler: 'gmail', approval: false },
  reply_to_email: { route: 'tool_plus_model', handler: 'gmail', approval: false },
  retrieve_schedule: { route: 'tool', handler: 'calendar', approval: false },
  create_event: { route: 'tool', handler: 'calendar', approval: true },
  search_drive: { route: 'unavailable_tool', handler: 'drive', approval: false },
  general_chat: { route: 'model', handler: 'conversation', approval: false },
}

function routeIntent(understanding) {
  return routePolicies[understanding?.primaryIntent] || routePolicies.general_chat
}

module.exports = { routeIntent, routePolicies }
