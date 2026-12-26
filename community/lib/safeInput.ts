const HTML_TAG_RE = /<\s*\/?\s*[a-zA-Z!][^>]*>/;
const SCRIPT_TAG_RE = /<\s*\/?\s*script\b/i;
const PHP_TAG_RE = /<\?(?:php|=)?|\?>/i;
const JS_PROTOCOL_RE = /javascript\s*:/i;
const EVENT_HANDLER_RE = /\bon[a-z]+\s*=/i;
const JS_CODE_RE =
  /(\beval\s*\()|(\bFunction\s*\()|(\bnew\s+Function\b)|(\bimport\s*\()|(\brequire\s*\()|(\bdocument\.(cookie|write|location)\b)|(\bwindow\.(location|eval)\b)|(\batob\s*\()|(\bfromCharCode\b)/i;
const PHP_CODE_RE =
  /(\bbase64_decode\s*\()|(\bsystem\s*\()|(\bshell_exec\s*\()|(\bpassthru\s*\()|(\bexec\s*\()|(\bpreg_replace\s*\([^)]{0,200}\/e)/i;
const SQL_INJECTION_RE =
  /(\bunion\s+select\b)|(\bselect\b[^\n;]{1,200}?\bfrom\b)|(\binsert\s+into\b)|(\bdelete\s+from\b)|(\bdrop\s+(table|database)\b)|(\balter\s+table\b)|(\btruncate\s+table\b)|(\b(exec|execute)\s*\()|(\bxp_\w+\b)|(\b(or|and)\b\s+\d+\s*=\s*\d+)|(;\s*(select|insert|update|delete|drop|alter|truncate)\b)|(\/\*|\*\/)|(--\s+)/i;

export function findUnsafeInputReason(value: string): string | null {
  if (SCRIPT_TAG_RE.test(value)) return "Script tags are not allowed";
  if (PHP_TAG_RE.test(value) || PHP_CODE_RE.test(value)) return "PHP code is not allowed";
  if (JS_CODE_RE.test(value)) return "JavaScript code is not allowed";
  if (HTML_TAG_RE.test(value) || JS_PROTOCOL_RE.test(value) || EVENT_HANDLER_RE.test(value)) {
    return "HTML tags and event handlers are not allowed";
  }
  if (SQL_INJECTION_RE.test(value)) return "SQL-like patterns are not allowed";
  return null;
}
