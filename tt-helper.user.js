// ==UserScript==
// @name         Trusted Tradies – register search helper
// @namespace    https://trustedtradies.com
// @version      1.2
// @description  When a Trusted Tradies link (review page or checker workbench) opens the NHBRC or CIDB register, fills in the contractor and runs the search. Replaces the older 'register autofill' script.
// @match        https://www.eservices.nhbrc.org.za/Home/CertificateVerication*
// @match        https://portal.cidb.org.za/RegisterOfContractors/*
// @grant        none
// @run-at       document-idle
// @downloadURL  https://trustedtradies.com/tt-helper.user.js
// @updateURL    https://trustedtradies.com/tt-helper.user.js
// ==/UserScript==
(function () {
  'use strict';
  // Only acts when the link from the review page carries #tt=<name>. Normal visits are untouched.
  var m = location.hash.match(/(?:^#|&)tt=([^&]*)/);
  if (!m) return;
  var name = '';
  try { name = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim(); } catch (e) { return; }
  if (!name) return;
  history.replaceState(null, '', location.pathname + location.search); // run once only
  // Older checker-workbench links send {"name","legal","nhbrc"} as JSON instead of a plain name.
  var nhbrcNo = '';
  if (name.charAt(0) === '{') {
    try {
      var d = JSON.parse(name);
      nhbrcNo = String(d.nhbrc || '').trim();
      if (/cidb\.org\.za$/.test(location.hostname)) {
        name = '*' + String(d.name || d.legal || '').replace(/\b(pty|ltd|limited|cc|t\/a)\b\.?/ig, '').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim() + '*';
      } else {
        name = String(d.legal || d.name || '').trim();
      }
    } catch (e) { return; }
    if (!name || name === '**') return;
  }

  function waitFor(find, done, tries) {
    tries = tries == null ? 80 : tries;
    var el = find();
    if (el) return done(el);
    if (tries > 0) setTimeout(function () { waitFor(find, done, tries - 1); }, 250);
  }
  function setValue(el, v) {
    var setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  if (/nhbrc\.org\.za$/.test(location.hostname)) {
    // NHBRC builder verification: choose "Company Name", fill the name, press Search.
    waitFor(function () { return document.querySelector('input[name="SearchType"][value="' + (nhbrcNo ? 'RegNo' : 'CompanyName') + '"]'); }, function (radio) {
      radio.click();
      waitFor(function () { return document.querySelector('input[name="CertificateNo"]'); }, function (box) {
        setValue(box, nhbrcNo || name);
        var btn = document.querySelector('[name="searchButton"], #searchButton, form button[type="submit"], form input[type="submit"]');
        setTimeout(function () { if (btn) btn.click(); else if (box.form) box.form.submit(); }, 150);
      });
    });
  } else if (/cidb\.org\.za$/.test(location.hostname)) {
    // CIDB register of contractors. The page first loads its own default list (thousands of rows);
    // wait for that to finish, otherwise it overwrites our search results.
    var findBox = function () {
      return document.querySelector('.entitylist-search input, input.query, input[placeholder*="asterisk"], input[title*="asterisk"]');
    };
    var gridLoaded = function () {
      var rows = document.querySelectorAll('.entity-grid table tbody tr');
      var loading = [].some.call(document.querySelectorAll('.entity-grid .view-loading, .entity-grid .loading'), function (el) { return el.offsetParent !== null; });
      return rows.length > 0 && !loading;
    };
    var countText = function () { var a = document.querySelector('.entity-grid [role="alert"], [role="alert"]'); return a ? a.textContent : ''; };
    var runSearch = function (box) {
      setValue(box, name);
      var wrap = box.closest('.entitylist-search, .input-group, form, div');
      var btn = wrap && wrap.querySelector('button, input[type="submit"]');
      if (btn) btn.click();
      else box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
    };
    waitFor(function () { var b = findBox(); return b && gridLoaded() ? b : null; }, function (box) {
      setTimeout(function () {
        var before = countText();
        runSearch(box);
        // Safety net: if the default list comes back over our results, search once more.
        setTimeout(function () {
          var b = findBox();
          if (b && countText() === before) runSearch(b);
        }, 12000);
      }, 1200);
    }, 160);
  }
})();
