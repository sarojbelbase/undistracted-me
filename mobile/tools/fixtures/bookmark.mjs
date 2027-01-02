// Bookmarks: what a typed link becomes, the name made of an address and the host.
import { linkFrom } from '../../../app/utilities/sanitize.js';
import { getHostname } from '../../../app/utilities/favicon.js';
import { shorthandFromUrl } from '../../../app/utilities/index.js';

const typed = [
  'github.com', 'https://github.com', 'HTTPS://GitHub.com/A?b=C#D', 'http://example.com:80/x', 'https://example.com:443',
  'https://example.com:8443/a', 'example.com:8080', 'localhost', 'localhost:3000', '127.0.0.1/admin', '192.168.1.1',
  'word', '', '   ', 'two words', '//example.com', 'ftp://example.com', 'javascript:alert(1)', 'mailto:a@example.com',
  'data:text/html,x', 'example.com/a/b/', 'https://example.com/path?q=1&r=%20', 'https://user@example.com/',
  'münchen.de', 'https://example.com/क', ' github.com/ ', 'www.example.co.uk',
];
const urls = [
  'https://github.com/', 'https://www.example.com/page', 'https://app.example.com', 'https://m.mobile.example.org',
  'https://app.com', 'https://docs.google.com/x', 'http://localhost:3000/', 'github.com', 'not a link', '',
  'https://xn--mnchen-3ya.de/',
];

export default {
  linkFrom: { fn: linkFrom, cases: typed.map((t) => ({ args: [t] })) },
  getHostname: { fn: getHostname, cases: urls.map((u) => ({ args: [u] })) },
  shorthandFromUrl: { fn: shorthandFromUrl, cases: urls.map((u) => ({ args: [u] })) },
};
