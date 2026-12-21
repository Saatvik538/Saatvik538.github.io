/* Games hub. Older links pointed at games.html#spikeball and the like; send those to the game's own page. */
(function () {
  'use strict';
  function go() { var name = location.hash.slice(1); if (['fathom', 'spikeball', 'cube', 'chess', 'island', 'pickleball'].indexOf(name) >= 0) location.replace(name + '.html'); }
  window.addEventListener('hashchange', go); go();
})();
