/** Notes: the settings, and every word of the full-screen editor. The calendar row is shared (widgets/CalendarChoice.jsx). */

export const NOTES_COPY = {
  section: 'In Note Mode',

  clock: { label: 'Clock and date', description: 'Time and day above your note' },
  weather: { label: 'Weather', description: 'The temperature beside them' },

  page: 'Notes',
  title: 'Title',
  body: 'Start typing…',
  words: (n) => `${n} ${n === 1 ? 'word' : 'words'}`,

  format: {
    open: 'Format',
    kinds: 'Kind of line',
    bar: 'Format the selected text',
    // `sign` is what you can type at the start of a line instead.
    blocks: {
      text: { label: 'Text' },
      h1: { label: 'Big heading', sign: '#' },
      h2: { label: 'Heading', sign: '##' },
      h3: { label: 'Small heading', sign: '###' },
      bullet: { label: 'List', sign: '-' },
      number: { label: 'Numbered list', sign: '1.' },
      check: { label: 'Checklist', sign: '[ ]' },
      quote: { label: 'Quote', sign: '>' },
      code: { label: 'Code', sign: '```' },
      rule: { label: 'Line', sign: '---' },
    },
    mixed: 'Mixed',
    marks: {
      bold: 'Bold',
      italic: 'Italic',
      underline: 'Underline',
      strikethrough: 'Strike out',
      highlight: 'Highlight',
      code: 'Code',
      link: 'Link',
    },
  },

  link: {
    add: 'Add link',
    edit: 'Edit link',
    save: 'Save link',
    remove: 'Remove link',
    address: 'Web address',
    addressPlaceholder: 'example.com',
    text: 'Text',
    textPlaceholder: 'The address, if left empty',
    wrong: 'That is not a web address',
  },
};
