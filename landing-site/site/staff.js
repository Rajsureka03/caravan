/* Caravan showcase: the University staff view (Nov 12, 2026).
   /#staff (and #staff-why, #staff-how, #staff-faq) shows the five-part page for international offices and career services
   instead of the student page; any other hash shows the student page. The header's Students / University staff switch,
   the staff nav and the staff call-to-action follow the view. Staff "demo" links open an email to Caravan with the same
   address and wording as Get involved → University staff (app.js). */
(function () {
  'use strict';
  var body = document.body, student = document.getElementById('main'), staff = document.getElementById('staff-main');
  if (!staff || !student) return;
  var title = document.title, STAFF_TITLE = 'Caravan for university staff · International offices and career services';
  var EMAIL = window.CaravanContact || 'hello@caravan-placeholder.example';
  var mail = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Campus walkthrough request') + '&body=' + encodeURIComponent('Hi Caravan team,\n\nI work at [office] at [university]. I’d like a 15-minute walkthrough of Caravan for our international students.\n\nThe questions students ask us most:\n- \n\nThanks,\n');
  Array.prototype.forEach.call(document.querySelectorAll('[data-staff-mail]'), function (a) { a.href = mail; });

  var menu = document.querySelector('.menu-btn'), snav = document.getElementById('nav-staff');
  function isStaff() { return /^#staff(-|$)/.test(location.hash); }
  function route(scroll) {
    var on = isStaff();
    body.classList.toggle('view-staff', on);
    staff.hidden = !on; student.hidden = on;
    document.title = on ? STAFF_TITLE : title;
    Array.prototype.forEach.call(document.querySelectorAll('.vw a'), function (a) { var cur = (a.getAttribute('data-view') === 'staff') === on; if (cur) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (menu) menu.setAttribute('aria-controls', on ? 'nav-staff' : 'nav');
    if (snav) snav.classList.remove('open');
    if (!scroll) return;
    var id = location.hash.slice(1), t = id && document.getElementById(id);
    if (on && (id === 'staff' || !t)) window.scrollTo(0, 0);
    else if (t) t.scrollIntoView();
  }
  if (menu && snav) {
    menu.addEventListener('click', function () {   // app.js handles the student nav; in the staff view this one opens instead
      if (!isStaff()) return;
      var open = !snav.classList.contains('open'); snav.classList.toggle('open', open);
      menu.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    Array.prototype.forEach.call(snav.querySelectorAll('a'), function (a) { a.addEventListener('click', function () { snav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); }); });
  }
  window.addEventListener('hashchange', function () { route(true); });
  route(true);
  // a direct visit to /#staff should open at the top of the staff page, not wherever the browser restored
  if (isStaff() && location.hash === '#staff') setTimeout(function () { window.scrollTo(0, 0); }, 0);
})();
