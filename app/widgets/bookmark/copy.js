/** Bookmark: the words of the card, of the dialog that adds one and of its settings. */
import { ADD_DIALOG, SAVE_BOOKMARK } from '../../constants/copy';

export const BOOKMARK_COPY = {
  title: 'Bookmark',
  tile: 'Add a site', // the empty card, which is very small
  tileWide: 'Add a bookmark',
  open: (name) => `Go to ${name}`,

  dialog: {
    add: { title: 'New bookmark', subtitle: 'A site you open with one click', submit: 'Add bookmark' },
    keep: { title: SAVE_BOOKMARK, subtitle: 'Adds it to your widgets', submit: SAVE_BOOKMARK },
    edit: { submit: ADD_DIALOG.save },
  },

  preview: { title: 'Your bookmark', text: 'It fills in as you type' },
  link: {
    label: 'Link',
    placeholder: 'example.com',
    invalid: 'That is not a link. Try one like example.com',
  },
  name: { label: 'Name', placeholder: 'My site' },
  icon: {
    label: 'Icon',
    options: [
      { value: 'favicon', label: 'Site icon' },
      { value: 'letter', label: 'Letter' },
    ],
    refresh: 'Load the icon again',
  },
};
