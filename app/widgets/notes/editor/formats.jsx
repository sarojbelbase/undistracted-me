/** The icons and order of the Format menu and of the bar on selected text. The words are in ../copy.js. */
import {
  CodeSlash, DashLg, Highlighter, Link45deg, ListCheck, ListOl, ListUl, Quote, TextLine,
  TypeBold, TypeH1, TypeH2, TypeH3, TypeItalic, TypeStrike, TypeUnderline,
} from '../../../icons';
import { mod, modShift } from './keys';

export const BLOCKS = [
  { id: 'text', Icon: TextLine },
  { id: 'h1', Icon: TypeH1 },
  { id: 'h2', Icon: TypeH2 },
  { id: 'h3', Icon: TypeH3 },
  { id: 'bullet', Icon: ListUl, group: true },
  { id: 'number', Icon: ListOl },
  { id: 'check', Icon: ListCheck },
  { id: 'quote', Icon: Quote, group: true },
  { id: 'code', Icon: CodeSlash },
  { id: 'rule', Icon: DashLg },
];

export const MARKS = [
  { id: 'bold', Icon: TypeBold, keys: mod('B') },
  { id: 'italic', Icon: TypeItalic, keys: mod('I') },
  { id: 'underline', Icon: TypeUnderline, keys: mod('U') },
  { id: 'strikethrough', Icon: TypeStrike, keys: modShift('X') },
  { id: 'highlight', Icon: Highlighter, keys: modShift('H') },
  { id: 'code', Icon: CodeSlash, keys: mod('E') },
  { id: 'link', Icon: Link45deg, keys: modShift('K') },
];
