// public/js/zoie-attribution.js
// Version: 1.0.0
// Changelog:
//   1.0.0 (2026-11-30) - Initial release. Saves first-touch marketing
//                        parameters and fills the hidden form fields.
// Loaded by: the shared site layout (src/layouts/Base.astro), on every page, with "defer".
// Used by:   the consultation form on /contact/ (hidden inputs).
(function () {
  'use strict';
  var KEY = 'oak_attribution_v1';
  var PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term',
                'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid'];

  function read() {
    try { return JSON.parse(window.sessionStorage.getItem(KEY) || 'null'); }
    catch (e) { return null; }
  }
  function write(data) {
    try { window.sessionStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { /* storage blocked: the current page URL is still used */ }
  }

  try {
    var query = new URLSearchParams(window.location.search);
    var fresh = {};
    var hasFresh = false;
    PARAMS.forEach(function (name) {
      var value = (query.get(name) || '').slice(0, 255);
      if (value) { fresh[name] = value; hasFresh = true; }
    });

    var saved = read();
    if (hasFresh || !saved) {
      saved = fresh;
      saved.landing_page = window.location.pathname.slice(0, 255);
      saved.referrer = (document.referrer || '').slice(0, 255);
      write(saved);
    }

    var names = PARAMS.concat(['landing_page', 'referrer']);
    names.forEach(function (name) {
      var inputs = document.querySelectorAll('form.consult input[name="' + name + '"]');
      for (var i = 0; i < inputs.length; i++) {
        inputs[i].value = saved[name] || '';
      }
    });
  } catch (e) {
    /* Never block the page or the form if attribution fails. */
  }
}());
