// MySQL's `dateStrings: true` returns TIMESTAMP columns as naive "YYYY-MM-DD HH:mm:ss" strings
// already converted to the session's IST timezone (see the pool's `SET time_zone` in
// mysql-repository.js). Node's own `new Date(...)` parses that naive space-separated form using
// the process's local timezone (UTC on the server), so arithmetic on it silently drifts by 5:30 —
// parse explicitly as IST instead of letting Node guess.
function parseIstTimestamp(value) {
  if (!value) return null;
  return new Date(`${value.replace(' ', 'T')}+05:30`);
}

export { parseIstTimestamp };
