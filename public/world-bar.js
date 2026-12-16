/* message bar + keyboard handling for the World screen (kept in its own file because the site blocks inline scripts) */
function toggleWorldEmotes(){ document.getElementById('world-emote-menu').classList.toggle('open'); }
        function showWorldBar(show){
          document.getElementById('world-bar').style.display = show ? 'flex' : 'none';
          document.getElementById('world-chat-toggle').style.display = show ? 'none' : 'block';
          document.getElementById('world-emote-menu').classList.remove('open');
          if (show) { var i = document.getElementById('world-chat-input'); if (i) i.focus(); }
        }
        // touching the game hides the message bar (capture phase, so it works even if the game handles the touch itself)
        function hideBarOnTouch(){
          var i = document.getElementById('world-chat-input'); if (i) i.blur();
          showWorldBar(false);
        }
        var stage = document.getElementById('world-stage');
        // listen at the very top of the page, before anything else can swallow the touch; only touches on the game itself count
        ['pointerdown', 'touchstart', 'mousedown'].forEach(function(t){
          window.addEventListener(t, function(e){
            if (e.target && e.target.id === 'world-canvas' && document.getElementById('world-screen').style.display !== 'none') hideBarOnTouch();
          }, { capture: true, passive: true });
        });

        // while the keyboard is open: fit the World to the visible area (so the character stays in view) and hide the top buttons
        (function(){
          var vv = window.visualViewport, ws = document.getElementById('world-screen'), top = document.getElementById('world-topbar');
          if (!vv) return;
          var fitted = false;
          function fit(){
            if (getComputedStyle(ws).display === 'none') return;
            var keyboard = window.innerHeight - vv.height > 120;
            if (keyboard) {
              ws.style.top = vv.offsetTop + 'px'; ws.style.bottom = 'auto'; ws.style.height = vv.height + 'px';
              top.style.display = 'none'; fitted = true;
              window.scrollTo(0, 0);
              window.dispatchEvent(new Event('resize'));       // lets the game redraw to the smaller area
            } else if (fitted) {
              ws.style.top = '0'; ws.style.bottom = '0'; ws.style.height = '';
              top.style.display = ''; fitted = false;
              window.dispatchEvent(new Event('resize'));
            }
          }
          vv.addEventListener('resize', fit);
          vv.addEventListener('scroll', fit);
        })();
        // every time the World is opened again, start with the bar visible
        new MutationObserver(function(){
          var w = document.getElementById('world-screen');
          if (w.style.display !== 'none') return;
          document.getElementById('world-bar').style.display = 'flex';
          document.getElementById('world-chat-toggle').style.display = 'none';
        }).observe(document.getElementById('world-screen'), { attributes: true, attributeFilter: ['style'] });
