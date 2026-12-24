/** The class of every kind of text in a note. Styled in styles/_lexical.scss, copied by NotePreview. */
export const theme = {
  heading: { h1: 'lex-h1', h2: 'lex-h2', h3: 'lex-h3', h4: 'lex-h4', h5: 'lex-h4', h6: 'lex-h4' },
  paragraph: 'lex-p',
  quote: 'lex-blockquote',
  list: {
    ul: 'lex-ul',
    ol: 'lex-ol',
    listitem: 'lex-li',
    listitemChecked: 'lex-li-checked',
    listitemUnchecked: 'lex-li-unchecked',
    checklist: 'lex-checks',
    nested: { listitem: 'lex-nested-li' },
  },
  code: 'lex-code-block',
  hr: 'lex-rule',
  hrSelected: 'is-selected',
  text: {
    bold: 'lex-bold',
    italic: 'lex-italic',
    strikethrough: 'lex-strike',
    underline: 'lex-underline',
    underlineStrikethrough: 'lex-underline-strike',
    highlight: 'lex-highlight',
    code: 'lex-inline-code',
  },
  link: 'lex-link',
};
