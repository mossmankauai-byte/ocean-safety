/* Read log for the browser gates. Loaded before a check with node -r, it changes nothing the
 * check does: it only writes down every path the browser asks the check's own local server for,
 * found or not, one per line, into the file named by GATE_READS.
 *
 *   GATE_READS=/tmp/reads.txt node -r ./.github/checks/read-log.js .github/checks/scoring-check.js "$PWD"
 *   python3 .github/checks/gate-plan.py --verify scoring /tmp/reads.txt
 *
 * Why: on a pull request the workflow skips a browser gate when none of the files it reads has
 * changed (gate-plan.py holds the list). This log is how that list is kept true. If a gate ever
 * reads a file that is not on its list, the verify step fails that run and names the file.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const out = process.env.GATE_READS;
if (out) {
  fs.writeFileSync(out, '');
  const createServer = http.createServer;
  http.createServer = function (...args) {
    const srv = createServer.apply(this, args);
    srv.on('request', req => {
      let p = req.url.split('?')[0];
      try { p = decodeURIComponent(p); } catch (e) {}
      fs.appendFileSync(out, p + '\n');
    });
    return srv;
  };
}
