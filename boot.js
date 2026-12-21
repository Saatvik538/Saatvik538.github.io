/* Starts the game named on this page's <body data-game="…">. */
(function () {
  'use strict';
  function go() { var g = (window.GAMES || {})[document.body.dataset.game]; if (g && g.start) g.start(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
