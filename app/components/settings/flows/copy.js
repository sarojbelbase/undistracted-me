/**
 * Every word the Flows tab shows, keyed by setting or field.
 *
 * To change wording, change it here and nowhere else. An entry that needs a
 * name or a number is a small function. The names of recorded steps come from
 * `app/flows/`, and so do the notifications a run sends.
 *
 * A key that ends in `Fact`, and `warning`, is a promise about passwords,
 * storage or safety. Keep it true when you shorten it.
 */
import { DISCARD, plural as count } from '../../../constants/copy';

// Said in two places each.
const LIMIT = 'You can keep 50 flows. Delete one first.';
const BUSY = 'Another flow is running. Stop it first.';
const TOO_BIG = 'This file is too big to be a flow';
const GONE = 'This flow is not on this device';

export const FLOWS_COPY = {
  // ─── The tab ───────────────────────────────────────────────────────────────

  list: {
    title: 'Your flows',
    record: 'Record a flow',
    import: 'Import',
    importAria: 'Import a shared flow file',
    loading: 'Loading flows…',
    error: 'Could not load flows',
    retry: 'Try again',
    noteFact: "Steps and details are encrypted on this device and not synced. Hidden details can't be shown again.",
  },

  empty: {
    title: 'No flows yet',
    text: 'Record steps you repeat, like filling in a form',
  },

  // A recording that was stopped but never saved.
  draft: {
    text: (steps) => `Unsaved recording, ${count(steps, 'step')}. Save or discard it to record again.`,
    save: 'Save',
    discard: 'Discard',
  },

  row: {
    counts: (steps, details) =>
      details > 0 ? `${count(steps, 'step')}, ${count(details, 'detail')}` : count(steps, 'step'),
    usedBy: (n) => `Used by ${count(n, 'routine')}`,
    onItsOwn: 'Runs on its own',
    run: 'Run',
    runAria: (name) => `Run ${name}`,
    stop: 'Stop',
    stopAria: (name) => `Stop ${name}`,
  },

  menu: {
    edit: 'Edit',
    run: 'Run now',
    duplicate: 'Duplicate',
    export: 'Export',
    remove: 'Delete',
  },

  status: {
    never: 'Never ran',
    ran: (age) => `Ran ${age || 'recently'}`,
    running: (step, total) => `Running ${step} of ${total || '?'}`,
    waiting: (step) => `Needs you at step ${step}`,
    details: 'Add your details',
    failed: (step) => `Stopped at step ${step}`,
  },

  // Why a run stopped.
  reasons: {
    not_found: 'Could not find it on the page',
    covered: 'Something is covering it',
    disabled: 'It is turned off on the page',
    origin: 'The page moved to another site',
    input_site: 'Its detail is for another site',
    input_missing: 'Its detail was removed',
    blocked: 'The site ignored the click',
    bad_selector: "This step can't be read",
    timeout: 'The page took too long',
    stopped: 'It was stopped',
    missing: GONE,
    busy: 'Another flow is running',
    unattended: 'Run on its own is off',
    vault: "This flow can't be opened on this device",
    no_tab: 'The tab could not open',
    other: 'It stopped',
  },

  notices: {
    busy: BUSY,
    notStarted: 'Could not start this flow. Try again.',
    // Only said when routines still run it.
    deleted: (name, routines) =>
      `Deleted ${name}. ${count(routines, 'routine')} still ${routines === 1 ? 'uses' : 'use'} it.`,
    duplicated: (name) => `Duplicated ${name}`,
    notDuplicated: 'Could not duplicate this flow. Try again.',
    exportedFact: (name) => `Exported ${name} without passwords or typed text`,
    notExported: 'Could not export this flow. Try again.',
    fileTooBig: TOO_BIG,
    fileUnread: 'Could not read the file. Try again.',
    imported: (name, details) =>
      details > 0 ? `Added ${name}. Fill in ${count(details, 'detail')}.` : `Added ${name}`,
    recordingSaved: (name) => `Saved ${name}`,
    recordingNotSaved: 'Could not save this recording. Try again.',
    recordingStarted: 'Recording started. Do your steps in the tab, then stop and save.',
  },

  // Why a shared file could not be read, keyed by the code from app/flows/share.js.
  share: {
    too_large: TOO_BIG,
    not_json: 'This is not a flow file. Choose another one.',
    wrong_format: 'This is not a flow file. Choose another one.',
    newer: 'This flow needs a newer version. Update the extension and try again.',
    invalid: "This flow file can't be used. Ask for a new one.",
  },

  // What to fix in the editor, keyed by the code from flowProblems().
  issues: {
    empty: (step) => `Step ${step} types nothing. Add text or pick a detail.`,
    gone: (step) => `Step ${step} uses a removed detail. Pick another one.`,
    site: (name, site, step, other) => `"${name}" is for ${site}, but step ${step} runs on ${other}`,
    loop: () => 'A "For each" group may run only once',
    unused: (name) => `"${name}" is not used by any step`,
    unfilled: (name) => `"${name}" has no value yet. The flow will stop and ask you for it.`,
  },

  // ─── Record and import ─────────────────────────────────────────────────────

  record: {
    title: 'Record a flow',
    subtitle: 'Do the steps once in a tab',
    name: { label: 'Name (optional)', aria: 'Flow name', placeholder: 'Morning report' },
    url: {
      label: 'Start at',
      placeholder: 'https://example.com',
      hint: 'A tab opens here and starts recording',
      invalid: 'Enter a full link, like https://example.com',
    },
    noteFact: 'A password you type is saved hidden and encrypted. Fields marked as card or one-time code are skipped.',
    cancel: 'Cancel',
    submit: 'Start recording',
    submitting: 'Starting…',
    errors: {
      unsupported: "This page can't be recorded. Try a normal website.",
      busy: 'Another recording is running. Stop it first.',
      no_tab: 'Could not open that page. Try again.',
      noExtension: 'Recording needs the browser extension',
      other: 'Could not start recording. Try again.',
    },
  },

  import: {
    title: 'Import a flow',
    subtitle: (steps, host) => `${count(steps, 'step')}${host ? `, starts at ${host}` : ''}`,
    name: { label: 'Name', aria: 'Flow name' },
    need: {
      label: 'You fill in',
      aria: 'Details you need to enter',
      noteFact: 'Shared flows leave out passwords and typed text',
      none: 'Nothing. You can run it right away.',
    },
    warning: 'Made by someone else? Check its steps first. It clicks and types on the sites it visits.',
    cancel: 'Cancel',
    submit: 'Add flow',
    submitting: 'Adding…',
    errors: {
      limit: LIMIT,
      other: 'Could not add this flow. Try again.',
    },
  },

  // ─── "Run a flow" in a routine ─────────────────────────────────────────────

  runFlow: {
    flowId: { label: 'Flow', aria: 'Flow to run', placeholder: 'Choose a flow' },
    none: 'No flows yet',
    record: 'Record one',
    gone: GONE,
    notReady: (fix) => `This flow can't run on its own yet. ${fix}`,
    open: 'Open Flows',
    ready: 'Ready to run on its own',
    asks: 'It asks you for something while it runs',
    watch: 'Opens a tab you can watch',
    // What to do first so it can run on its own.
    fixes: {
      missing_details: 'Add the missing details.',
      needs_you: 'It asks you for something, so it needs you there.',
      untested: 'Test it, then turn on “Run on its own”.',
      off: 'Turn on “Run on its own” in the flow.',
    },
  },

  // ─── The editor ────────────────────────────────────────────────────────────

  editor: {
    title: 'Edit flow',
    loading: 'Loading flow…',
    unreadable: {
      title: "Can't open this flow",
      text: "It can't be read on this device. Record it or import it again.",
    },
    name: { aria: 'Flow name', placeholder: 'Flow name' },
    views: { aria: 'Editor view', steps: 'Steps', details: 'Details', run: 'Run' },
    status: {
      untested: 'Not tested yet',
      tested: (age) => `Tested ${age}`,
      dirty: 'Unsaved changes',
      saving: 'Saving…',
    },
    test: 'Test run',
    cancel: 'Cancel',
    save: 'Save',
    saving: 'Saving…',
    discard: DISCARD,
    problems: {
      aria: 'Things to fix',
      fix: 'Fix',
      more: (n) => `Show ${n} more`,
      fewer: 'Show fewer',
    },
    errors: {
      too_large: 'This flow is too big to save. Remove some steps.',
      limit: LIMIT,
      no_storage: 'Could not save right now. Try again.',
      invalid: 'A flow needs at least one step',
      other: 'Could not save this flow. Try again.',
      noExtension: 'Test runs need the browser extension',
      busy: BUSY,
      notStarted: 'Could not start a test run. Try again.',
    },
  },

  // ─── Steps ─────────────────────────────────────────────────────────────────

  steps: {
    // Names for a step that was recorded without one.
    types: {
      goto: 'Open',
      click: 'Click',
      type: 'Type in',
      select: 'Choose in',
      check: 'Tick',
      key: 'Press a key',
      wait: 'Wait',
      handoff: 'Your turn',
      if: 'If',
      each: 'For each',
    },
    openPage: 'Open a page',
    somewhere: 'something',
    wait: (seconds) => `Wait ${count(seconds, 'second')}`,
    // What a step works on, "Button on example.com".
    kinds: {
      a: 'Link',
      button: 'Button',
      input: 'Field',
      textarea: 'Field',
      select: 'List',
      check: 'Checkbox',
    },
    on: (kind, site) => `${kind} on ${site}`,
    waitsForYou: 'It waits for you here',

    // "If" in one line.
    exists: (name) => `If ${name} is on the page`,
    absent: (name) => `If ${name} is not on the page`,
    text: (name, how, what) => `If the text of ${name} ${how} "${what}"`,
    value: (name, how, what) => `If the value of ${name} ${how} "${what}"`,
    checked: (name) => `If ${name} is ticked`,
    unchecked: (name) => `If ${name} is not ticked`,
    each: (name) => `For each ${name}`,

    start: 'Start',
    done: 'Done',
    then: 'Then',
    else: 'Otherwise',
    nothing: 'Nothing happens',
    loop: 'Repeat for each match',
    skipped: 'Skipped if missing',

    add: (where) => `Add a step ${where}`,
    atStart: 'at the start',
    after: (label) => `after ${label}`,
    addWait: 'Wait',
    addPause: 'Pause for me',

    removeStep: 'Remove step',
    removeBlock: 'Remove group',
    removed: 'Step removed',
    undo: 'Undo',

    select: (label) => `Select ${label}`,
    selection: {
      aria: 'Selected steps',
      count: (n) => `${n} selected`,
      if: 'Run only if',
      each: 'Repeat for each',
      clear: 'Clear',
      hint: 'Pick steps in a row, starting with a click or typed text',
    },
  },

  // The fields of an open step, keyed by what they set.
  fields: {
    url: { label: 'Link' },
    from: {
      label: 'Text comes from',
      typed: 'Type it here',
      saveNew: 'Save as a new detail',
      untitled: 'Untitled detail',
      gone: 'Removed detail',
    },
    text: 'Text to type',
    option: 'Option to choose',
    detail: {
      hidden: (site) => (site ? `Hidden detail for ${site}` : 'Hidden detail'),
      visible: (site) => (site ? `Visible detail for ${site}` : 'Visible detail'),
      gone: 'This detail was removed',
      edit: 'Edit details',
    },
    ms: { label: 'Wait for', seconds: (n) => count(n, 'second') },
    pause: { label: 'What to tell you', placeholder: 'Do this step yourself' },
    optional: "Skip if it isn't there",
    // An If and a For each both point at something on the page.
    onPage: { placeholder: 'Choose something on the page', unnamed: 'Something on the page' },
    target: { label: 'If', aria: 'What to check' },
    kind: {
      label: 'Check',
      exists: 'It is on the page',
      absent: 'It is not on the page',
      text: 'Its text',
      value: 'Its value',
      checked: 'Whether it is ticked',
    },
    op: {
      label: 'How it matches',
      equals: 'is',
      not_equals: 'is not',
      contains: 'contains',
      not_contains: 'does not contain',
    },
    value: { label: 'Text', placeholder: 'Paid' },
    checked: { label: 'It is', on: 'Ticked', off: 'Not ticked' },
    anchor: {
      label: 'Repeat for each',
      once: "Others like this one can't be found, so it runs once",
    },
    unwrap: 'Ungroup steps',
  },

  // ─── Details ───────────────────────────────────────────────────────────────

  details: {
    title: 'Details',
    add: 'Add a detail',
    introFact: 'What this flow types for you. Encrypted on this device and not synced.',
    empty: {
      title: 'No details yet',
      text: 'Save a username or a password and this flow types it for you',
    },
    card: 'Detail',
    name: { label: 'Name', aria: 'Detail name', placeholder: 'Password' },
    kind: { label: 'Once saved', aria: 'Visible or hidden', text: 'Visible', secret: 'Hidden' },
    hint: { label: 'Note (optional)', aria: 'Note', placeholder: 'Where it comes from or who it is for' },
    origin: { label: 'Only on this site', any: 'Any site' },
    value: {
      label: 'Value',
      aria: (name) => `Value for ${name}`,
      placeholder: 'Not set',
      saved: "Saved. It can't be shown again.",
      replace: 'Replace',
      keep: 'Keep saved',
      ask: 'You will type this each time it runs. Nothing is saved.',
    },
    ask: { label: 'Ask me every time', aria: (name) => `Ask me every time for ${name}` },
    unused: 'Not used by any step yet',
    used: (steps, names) => `Used in ${count(steps, 'step')}: ${names}. Pick another detail there to remove this one.`,
    remove: 'Remove',
  },

  // ─── Run ───────────────────────────────────────────────────────────────────

  run: {
    title: 'How it runs',
    visible: { label: 'Show the tab', hint: 'Some sites pause in background tabs' },
    waitMs: {
      label: 'Wait up to',
      hint: 'How long a step waits for the page',
      seconds: (n) => count(n, 'second'),
    },
    allowUnattended: { label: 'Run on its own', hint: 'Lets a routine run it while you are away' },
    checks: {
      aria: 'Before it can run on its own',
      tested: 'Tested with these steps',
      untested: 'Not tested with these steps',
      untestedHint: 'Run it once while you watch',
      changedHint: 'You changed the steps. Save and test again.',
      filled: 'Every detail has a value',
      unfilled: 'A detail has no value',
      unfilledHint: 'Fill it in',
      openDetails: 'Open details',
      free: 'It never needs you',
      needsYou: 'It needs you',
      asks: (name) => `"${name}" is set to ask every time`,
      pauses: (step) => `Step ${step} pauses for you`,
    },
    usedBy: {
      title: 'Used by',
      open: 'Open Routines',
      none: 'No routine runs this flow yet',
      off: 'Off',
      // When each routine starts it.
      triggers: {
        manual: 'When you run it',
        schedule: 'On a schedule',
        profile: 'When a profile turns on',
        location: 'When you are in a city',
        battery: 'When the battery runs low',
        app: 'When a site opens',
      },
      where: (trigger, profile) => (profile ? `${trigger}, ${profile}` : trigger),
    },
    last: {
      title: 'Last run',
      ok: 'Finished without a problem',
      failed: (step, why) => (why ? `Stopped at step ${step}: ${why}` : `Stopped at step ${step}`),
    },
  },
};
