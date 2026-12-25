// Runs before the first paint, so the page never flashes in the wrong colours or direction.
;(function () {
  var root = document.documentElement
  var dark = matchMedia('(prefers-color-scheme: dark)')
  var stored = function (key) {
    try {
      return localStorage.getItem(key)
    } catch (e) {
      return null
    }
  }
  var paint = function () {
    var choice = stored('look')
    var isDark = choice === 'dark' || (choice !== 'light' && dark.matches)
    root.dataset.theme = isDark ? 'dark' : 'light'
    var bar = document.querySelector('meta[name=theme-color]')
    if (bar) bar.setAttribute('content', isDark ? '#0b1311' : '#0a4d3c')
  }
  paint()
  dark.addEventListener('change', paint)
  addEventListener('look', paint)

  var base = new URL('.', document.currentScript.src).pathname
  var path = location.pathname.slice(base.length)
  // A reader who last used Dhivehi gets it again, but only at the front door.
  if (path === '' && !location.search && stored('lang') === 'dv') {
    history.replaceState(null, '', base + 'dv')
    path = 'dv'
  }
  if (/^dv(\/|$)/.test(path)) {
    root.lang = 'dv'
    root.dir = 'rtl'
  }
})()
