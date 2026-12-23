(() => {
/* Kde leží stránka, ktorú skript spomína v texte.

   Na statickom webe platí cesta napísaná v kóde. Na Shopify neplatí: stránky
   sú v `/pages/`. Stránka preto smie adresy oznámiť cez `window.KV_ADRESY`
   a tie majú prednosť. Keď ich neoznámi nikto, nemení sa nič. */
function kvAdresa(kluc, zaloha) {
  var a = (typeof window !== 'undefined' && window.KV_ADRESY) || null;
  return (a && a[kluc]) || zaloha;
}

      const root = document.getElementById('SoltecPremium');
      /* Dopytový formulár stojí pod konfigurátorom, ale mimo jeho koreňa —
         vnútri by zdedil úzku šírku konfigurátora a rozbil si rozloženie.
         Runtime ho preto hľadá aj v stránke. */
      const najdi = (vyber) => root.querySelector(vyber) || document.querySelector(vyber);
      if (!root || root.dataset.spReady === 'true') return;
      root.dataset.spReady = 'true';
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      /* Ground shadows are the heaviest decorative layer in the scene. Small
         devices keep the complete product geometry and controls, but omit
         this layer so the final model can still be rendered sharply. */
      const lowPowerGraphics = reducedMotion
        || (Number(navigator.deviceMemory || 8) <= 4
          && Number(navigator.hardwareConcurrency || 8) <= 4);
      root.dataset.spLowPower = String(lowPowerGraphics);
      root.classList.add('sp-motion-ready');
      const header = document.querySelector('.section-header');
      // The Koverta header hides on scroll down and returns on scroll up. Recomputing the
      // local nav offset on every scroll frame made it jitter, so we only switch between
      // two discrete positions and let CSS animate between them.
      let headerHeight = 0;
      let headerShown = null;
      const measureHeader = () => {
        if (!header) return;
        const rect = header.getBoundingClientRect();
        const h = Math.round(rect.height);
        if (h > 0) headerHeight = h;
      };
      const setStickyTop = () => {
        if (!header) { root.style.setProperty('--sp-sticky-top', '0px'); return; }
        const rect = header.getBoundingClientRect();
        // visible when its bottom edge sits at least half its height into the viewport
        const shown = rect.bottom > headerHeight * 0.5;
        if (shown === headerShown) return;
        headerShown = shown;
        root.style.setProperty('--sp-sticky-top', shown ? `${headerHeight}px` : '0px');
      };
      measureHeader();
      setStickyTop();

      const revealItems = [...root.querySelectorAll('[data-sp-reveal]')];
      if (!('IntersectionObserver' in window) || reducedMotion) {
        revealItems.forEach((item) => item.classList.add('is-visible'));
      } else {
        const revealObserver = new IntersectionObserver((entries) => entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }), { threshold: 0, rootMargin: '0px 0px -6% 0px' });
        // Stagger siblings inside the same grid so rows arrive one after another.
        const groups = new Map();
        revealItems.forEach((item) => {
          const parent = item.parentElement;
          if (!groups.has(parent)) groups.set(parent, 0);
          const index = groups.get(parent);
          if (index > 0) item.style.setProperty('--sp-delay', `${Math.min(index, 4) * 90}ms`);
          groups.set(parent, index + 1);
        });
        revealItems.forEach((item) => revealObserver.observe(item));
        // Safety net: rescue only what the visitor could already have seen. Revealing
        // everything would silently switch the whole page on 2.5s after load, so
        // nothing further down would ever animate as it scrolls into view.
        window.setTimeout(() => revealItems.forEach((item) => {
          if (item.getBoundingClientRect().top < window.innerHeight) item.classList.add('is-visible');
        }), 2500);
      }

      const navLinks = [...root.querySelectorAll('[data-sp-nav]')];
      const sections = navLinks.map((link) => root.querySelector(`#${link.dataset.spNav}`)).filter(Boolean);
      const localNav = root.querySelector('[data-sp-local-nav]');
      const isCarport = root.dataset.spPage === 'carport';
      let activeNavIndex = -1;
      let lastNavScrollY = window.scrollY;
      let navLockUntil = 0;
      let navHidden = false;
      let navIdleTimer = 0;
      let navInteracting = false;

      const setNavHidden = (hidden) => {
        if (!isCarport || !localNav || hidden === navHidden) return;
        navHidden = hidden;
        localNav.classList.toggle('is-auto-hidden', hidden);
        const navHeight = Math.max(3, Math.round(localNav.getBoundingClientRect().height));
        root.style.setProperty('--sp-local-nav-space', hidden ? '0px' : `${navHeight}px`);
      };

      const clearNavIdleTimer = () => {
        if (!navIdleTimer) return;
        window.clearTimeout(navIdleTimer);
        navIdleTimer = 0;
      };

      const canAutoHideNav = () => {
        if (!isCarport || !localNav) return false;
        const stickyTop = parseFloat(getComputedStyle(root).getPropertyValue('--sp-sticky-top')) || 0;
        const hero = root.querySelector('#sp-prehlad');
        const heroBottom = hero ? hero.getBoundingClientRect().bottom + window.scrollY : 0;
        return window.scrollY > heroBottom - stickyTop - 8;
      };

      const scheduleNavHide = (delay = 1450) => {
        if (!canAutoHideNav() || navInteracting) return;
        clearNavIdleTimer();
        navIdleTimer = window.setTimeout(() => {
          if (Date.now() > navLockUntil && !navInteracting) setNavHidden(true);
        }, delay);
      };

      const updateCarportNav = () => {
        if (!isCarport || !localNav || !sections.length) return;
        const scrollY = window.scrollY;
        const delta = scrollY - lastNavScrollY;
        const stickyTop = parseFloat(getComputedStyle(root).getPropertyValue('--sp-sticky-top')) || 0;
        const navHeight = localNav.offsetHeight || 52;
        const hero = root.querySelector('#sp-prehlad');
        const heroBottom = hero ? hero.getBoundingClientRect().bottom + scrollY : 0;
        const beyondHero = scrollY > heroBottom - stickyTop - 8;

        if (beyondHero) {
          if (Math.abs(delta) > 1) {
            setNavHidden(false);
            scheduleNavHide();
          } else if (Date.now() > navLockUntil) {
            scheduleNavHide(1200);
          }
        } else {
          clearNavIdleTimer();
          setNavHidden(false);
        }
        lastNavScrollY = scrollY;
        root.style.setProperty('--sp-local-nav-space', navHidden ? '0px' : `${navHeight}px`);

        const marker = scrollY + stickyTop + (navHidden ? 12 : navHeight + 12);
        const starts = sections.map((sectionItem) => sectionItem.getBoundingClientRect().top + scrollY);
        const ends = sections.map((sectionItem, index) => index < sections.length - 1 ? starts[index + 1] : sectionItem.getBoundingClientRect().bottom + scrollY);
        let index = 0;
        for (let i = 0; i < starts.length; i += 1) {
          if (marker >= starts[i]) index = i;
        }
        index = Math.max(0, Math.min(index, sections.length - 1));
        const span = Math.max(1, ends[index] - starts[index]);
        const segmentProgress = Math.max(0, Math.min(1, (marker - starts[index]) / span));

        navLinks.forEach((link, linkIndex) => {
          const active = linkIndex === index;
          link.classList.toggle('is-active', active);
          link.classList.toggle('is-complete', linkIndex < index);
          link.style.setProperty('--sp-segment', linkIndex < index ? '1' : active ? String(segmentProgress) : '0');
          if (active) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
        });

        if (activeNavIndex !== index) {
          activeNavIndex = index;
          const active = navLinks[index];
          if (active && active.parentElement) {
            const rail = active.parentElement;
            const desiredLeft = active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
            rail.scrollTo({ left: Math.max(0, desiredLeft), behavior: reducedMotion ? 'auto' : 'smooth' });
          }
        }
      };

      if (!isCarport && 'IntersectionObserver' in window) {
        const sectionObserver = new IntersectionObserver((entries) => {
          const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
          if (!visible) return;
          navLinks.forEach((link) => link.classList.toggle('is-active', link.dataset.spNav === visible.target.id));
          const active = navLinks.find((link) => link.dataset.spNav === visible.target.id);
          if (active && active.parentElement) {
            const rail = active.parentElement;
            const desiredLeft = active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
            rail.scrollTo({ left: Math.max(0, desiredLeft), behavior: reducedMotion ? 'auto' : 'smooth' });
          }
        }, { threshold: [0, .2, .5], rootMargin: '-30% 0px -55% 0px' });
        sections.forEach((sectionItem) => sectionObserver.observe(sectionItem));
      }

      const scrollToSection = (target) => {
        if (!target) return;
        if (!isCarport || !localNav) { target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' }); return; }
        setNavHidden(false);
        clearNavIdleTimer();
        navLockUntil = Date.now() + 1250;
        measureHeader();
        setStickyTop();
        const getTargetY = () => {
          const stickyTop = parseFloat(getComputedStyle(root).getPropertyValue('--sp-sticky-top')) || 0;
          const offset = stickyTop + localNav.offsetHeight + 10;
          return Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset);
        };
        window.scrollTo({ top: getTargetY(), behavior: reducedMotion ? 'auto' : 'smooth' });
        if (!reducedMotion) {
          window.setTimeout(() => {
            measureHeader();
            setStickyTop();
            const corrected = getTargetY();
            if (Math.abs(window.scrollY - corrected) > 3) window.scrollTo({ top: corrected, behavior: 'auto' });
          }, 680);
          window.setTimeout(() => scheduleNavHide(1600), 760);
        } else {
          scheduleNavHide(1600);
        }
      };

      if (isCarport && localNav) {
        localNav.addEventListener('pointerenter', () => {
          navInteracting = true;
          clearNavIdleTimer();
          setNavHidden(false);
        });
        localNav.addEventListener('pointerleave', () => {
          navInteracting = false;
          scheduleNavHide(1300);
        });
        localNav.addEventListener('focusin', () => {
          navInteracting = true;
          clearNavIdleTimer();
          setNavHidden(false);
        });
        localNav.addEventListener('focusout', (event) => {
          if (localNav.contains(event.relatedTarget)) return;
          navInteracting = false;
          scheduleNavHide(1300);
        });
      }

      root.querySelectorAll('a[href^="#"]').forEach((link) => link.addEventListener('click', (event) => {
        const target = root.querySelector(link.getAttribute('href'));
        if (!target) return;
        event.preventDefault();
        scrollToSection(target);
      }));

      const explorer = root.querySelector('[data-sp-explorer]');
      if (explorer) {
        const tabs = [...explorer.querySelectorAll('[data-sp-model]')];
        const panels = [...explorer.querySelectorAll('[data-sp-panel]')];
        const labels = [...explorer.querySelectorAll('[data-sp-selected-label]')];
        const descs = [...explorer.querySelectorAll('[data-sp-selected-desc]')];
        const counts = [...explorer.querySelectorAll('[data-sp-selected-count]')];
        let activeIndex = 0;
        const activate = (index, focus = false) => {
          activeIndex = (index + panels.length) % panels.length;
          tabs.forEach((tab, tabIndex) => {
            const active = tabIndex === activeIndex;
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
            if (active && focus) tab.focus({ preventScroll: true });
          });
          panels.forEach((panel, panelIndex) => {
            const active = panelIndex === activeIndex;
            panel.hidden = !active;
            panel.classList.remove('is-entering');
            if (active && !reducedMotion) requestAnimationFrame(() => panel.classList.add('is-entering'));
          });
          const activePanel = panels[activeIndex];
          labels.forEach((label) => { label.textContent = activePanel.dataset.spLabel || ''; });
          descs.forEach((desc) => { desc.textContent = activePanel.dataset.spDesc || ''; });
          counts.forEach((count) => { count.textContent = `${activeIndex + 1} / ${panels.length}`; });

        };
        tabs.forEach((tab, index) => {
          tab.addEventListener('click', () => activate(index));
          tab.addEventListener('keydown', (event) => {
            if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : index + (event.key === 'ArrowDown' ? 1 : -1);
            activate(nextIndex, true);
          });
        });
        explorer.querySelectorAll('[data-sp-prev]').forEach((button) => button.addEventListener('click', () => activate(activeIndex - 1)));
        explorer.querySelectorAll('[data-sp-next]').forEach((button) => button.addEventListener('click', () => activate(activeIndex + 1)));
        explorer.querySelectorAll('[data-sp-diagram-toggle]').forEach((button) => button.addEventListener('click', () => {
          const figure = button.closest('.sp-model-figure');
          const diagram = figure && figure.querySelector('[data-sp-diagram]');
          if (!diagram) return;
          const open = diagram.classList.toggle('is-open');
          button.setAttribute('aria-expanded', String(open));
          const symbol = button.querySelector('span');
          if (symbol) symbol.textContent = open ? '−' : '+';
        }));
        activate(0);
      }

      /* ------------------------------------------------- price configurator */
      const calc = root.querySelector('[data-sp-calc]');
      const priceNode = root.querySelector('[data-sp-price-data]');
      let priceData = null;
      if (calc && priceNode) {
        try { priceData = JSON.parse(priceNode.textContent); } catch (error) { priceData = null; }
      }
      if (calc && priceData) {
        const money = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 0 });
        const areaFormat = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 1 });
        const mm = (value) => `${money.format(value)} mm`;
        const out = (name) => calc.querySelector(`[data-sp-out-${name}]`);
        const modelButtons = [...calc.querySelectorAll('[data-sp-model-key]')];
        const loadButtons = [...calc.querySelectorAll('[data-sp-load-key]')];
        const widthSlider = calc.querySelector('[data-sp-width]');
        const lengthSlider = calc.querySelector('[data-sp-length]');
        const widthWrap = calc.querySelector('[data-sp-width-slider]');
        const widthFixed = calc.querySelector('[data-sp-width-fixed]');
        const widthFixedVal = calc.querySelector('[data-sp-width-fixed-val]');
        const loadField = calc.querySelector('[data-sp-load-field]');
        const boxEnabled = calc.querySelector('[data-sp-box-enabled]');
        const boxConfig = calc.querySelector('[data-sp-box-config]');
        const boxAvailability = calc.querySelector('[data-sp-box-availability]');
        const boxMaterial = calc.querySelector('[data-sp-box-material]');
        const boxWidth = calc.querySelector('[data-sp-box-width]');
        const boxDepth = calc.querySelector('[data-sp-box-depth]');
        const boxPriceOut = calc.querySelector('[data-sp-box-price]');
        const ceiling = calc.querySelector('[data-sp-ceiling]');
        const ledType = calc.querySelector('[data-sp-led-type]');
        const ledLength = calc.querySelector('[data-sp-led-length]');
        const ledQty = calc.querySelector('[data-sp-led-qty]');
        const sensorInputs = [...calc.querySelectorAll('[data-sp-sensor]')];
        const state = { key: priceData.order[0], w: 0, l: 0, load: 0, wValue: null, lValue: null };

        /* Ako v konfigurátore: rozmer medzi dvoma hodnotami cenníka sa platí
           podľa najbližšej väčšej, nie menšej. */
        const priceBandIndex = (values, value) => {
          if (!Array.isArray(values) || !values.length) return 0;
          const target = Number(value);
          for (let i = 0; i < values.length; i += 1) {
            if (target <= values[i] + 0.5) return i;
          }
          return values.length - 1;
        };
        const syncPriceBands = (currentModel) => {
          if (currentModel.type === 'grid') state.w = priceBandIndex(currentModel.widths, state.wValue);
          state.l = priceBandIndex(currentModel.lengths, state.lValue);
        };

        const paintTrack = (slider) => {
          const min = Number(slider.min) || 0;
          const max = Number(slider.max) || 1;
          const value = Number(slider.value);
          slider.style.setProperty('--sp-fill', `${((value - min) / (max - min || 1)) * 100}%`);
        };

        const setScale = (prefix, values) => {
          const min = calc.querySelector(`[data-sp-${prefix}-min]`);
          const max = calc.querySelector(`[data-sp-${prefix}-max]`);
          if (min) min.textContent = mm(values[0]);
          if (max) max.textContent = mm(values[values.length - 1]);
        };

        const getBoxTable = () => {
          const box = priceData.addons?.box;
          const family = box?.modelFamily?.[state.key];
          return family ? box?.tables?.[family] : null;
        };

        const syncBoxDimensions = (carportWidth, carportLength) => {
          const table = getBoxTable();
          if (!boxWidth || !boxDepth || !table) return;
          const syncSelect = (select, values, emptyLabel) => {
            const current = Number(select.value) || 0;
            select.innerHTML = '';
            values.forEach((value) => {
              const option = document.createElement('option');
              option.value = String(value);
              option.textContent = mm(value);
              select.appendChild(option);
            });
            if (values.length) {
              const selected = values.includes(current) ? current : values.reduce((best, value) => Math.abs(value - current) < Math.abs(best - current) ? value : best, values[0]);
              select.value = String(selected);
            } else {
              const option = document.createElement('option');
              option.value = '';
              option.textContent = emptyLabel;
              select.appendChild(option);
            }
            return values.length > 0;
          };
          const widths = table.constrainWidth ? table.widths.filter((value) => value <= carportWidth) : table.widths;
          const depths = table.depths.filter((value) => value <= carportLength);
          const hasWidth = syncSelect(boxWidth, widths, 'rozmer nie je dostupný');
          const hasDepth = syncSelect(boxDepth, depths, 'rozmer nie je dostupný');
          if (boxEnabled) {
            boxEnabled.disabled = !(hasWidth && hasDepth);
            if (boxEnabled.disabled) boxEnabled.checked = false;
          }
          if (boxAvailability) boxAvailability.hidden = Boolean(hasWidth && hasDepth);
          if (boxConfig) boxConfig.hidden = !(boxEnabled && boxEnabled.checked);
        };

        const getAddonTotal = (area, carportWidth, carportLength) => {
          const details = [];
          let total = 0;
          syncBoxDimensions(carportWidth, carportLength);

          if (boxEnabled?.checked && boxWidth?.value && boxDepth?.value) {
            const table = getBoxTable();
            const material = boxMaterial?.value || 'iso';
            const depth = String(boxDepth.value);
            const width = String(boxWidth.value);
            const boxPrice = table?.prices?.[material]?.[depth]?.[width] || 0;
            total += boxPrice;
            details.push(`box ${material === 'wood' ? 'drevo' : 'ISO'} ${money.format(Number(width))} × ${money.format(Number(depth))} mm: ${money.format(boxPrice)} €`);
            if (boxPriceOut) boxPriceOut.textContent = `${money.format(boxPrice)} €`;
          } else if (boxPriceOut) {
            boxPriceOut.textContent = '–';
          }

          const ceilingType = ceiling?.value || 'none';
          if (ceilingType !== 'none') {
            const rate = priceData.addons?.ceiling?.[ceilingType] || 0;
            const ceilingPrice = Math.round(area * rate);
            total += ceilingPrice;
            details.push(`${ceilingType === 'wood' ? 'drevený' : 'ALU'} strop: cca ${money.format(ceilingPrice)} €`);
          }

          const lightType = ledType?.value || 'none';
          if (lightType !== 'none') {
            const length = String(ledLength?.value || 500);
            const qty = Math.max(1, Math.min(12, Number(ledQty?.value) || 1));
            if (ledQty) ledQty.value = String(qty);
            const unit = priceData.addons?.led?.[lightType]?.[length] || 0;
            const ledPrice = unit * qty;
            total += ledPrice;
            details.push(`LED ${Number(length) / 1000} m × ${qty}: ${money.format(ledPrice)} €`);
          }

          sensorInputs.forEach((input) => {
            if (!input.checked) return;
            const key = input.dataset.spSensor;
            const value = priceData.addons?.sensors?.[key] || 0;
            const names = { wind: 'veterný senzor', rain: 'dažďový senzor', temp: 'teplotný senzor' };
            total += value;
            details.push(`${names[key] || key}: ${money.format(value)} €`);
          });

          return { total, details };
        };

        const render = () => {
          const model = priceData.models[state.key];
          const isGrid = model.type === 'grid';
          syncPriceBands(model);
          const width = isGrid ? Number(state.wValue) : model.width;
          const length = Number(state.lValue);
          const basePrice = isGrid
            ? model.prices[state.l][state.w]
            : model.prices[String(model.loads[state.load])][state.l];
          const loadLabel = isGrid ? model.loadNote : `${model.loads[state.load]} kg/m²`;
          const area = (width * length) / 1000000;
          const addons = getAddonTotal(area, width, length);
          const totalPrice = basePrice + addons.total;

          const widthOut = calc.querySelector('[data-sp-width-out]');
          const lengthOut = calc.querySelector('[data-sp-length-out]');
          if (widthOut) widthOut.textContent = mm(width);
          if (lengthOut) lengthOut.textContent = mm(length);

          if (out('model')) out('model').textContent = model.name;
          if (out('price')) out('price').textContent = `${money.format(totalPrice)} €`;
          if (out('base-price')) out('base-price').textContent = `${money.format(basePrice)} €`;
          if (out('addons-price')) out('addons-price').textContent = `${money.format(addons.total)} €`;
          if (out('addons-desc')) out('addons-desc').textContent = addons.details.length ? addons.details.join(' · ') : 'Bez doplnkov z kalkulačky.';
          if (out('size')) out('size').textContent = `${money.format(width)} × ${money.format(length)} mm`;
          if (out('area')) out('area').textContent = `${areaFormat.format(area)} m²`;
          if (out('cars')) out('cars').textContent = model.cars;
          if (out('load')) out('load').textContent = loadLabel;
          if (out('roof')) out('roof').textContent = model.roof;

          const addonPanels = [...calc.querySelectorAll('[data-sp-addon-panel]')];
          const anySensor = sensorInputs.some((input) => input.checked);
          addonPanels.forEach((panel) => {
            const key = panel.dataset.spAddonPanel;
            const selected = key === 'box' ? Boolean(boxEnabled?.checked) : key === 'ceiling' ? (ceiling?.value || 'none') !== 'none' : key === 'led' ? (ledType?.value || 'none') !== 'none' : key === 'sensors' ? anySensor : false;
            panel.classList.toggle('is-selected', selected);
          });
          const boxSummary = calc.querySelector('[data-sp-addon-summary="box"]');
          if (boxSummary) boxSummary.textContent = boxEnabled?.checked && boxPriceOut?.textContent && boxPriceOut.textContent !== '–' ? boxPriceOut.textContent : 'od 3 681 €';

          if (widthSlider) paintTrack(widthSlider);
          if (lengthSlider) paintTrack(lengthSlider);
        };

        const setModel = (key) => {
          const model = priceData.models[key];
          if (!model) return;
          state.key = key;
          modelButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.spModelKey === key)));

          const isGrid = model.type === 'grid';
          if (widthWrap) widthWrap.hidden = !isGrid;
          if (widthFixed) widthFixed.hidden = isGrid;
          if (loadField) loadField.hidden = isGrid;

          if (isGrid && widthSlider) {
            const preferred = Number.isFinite(Number(model.defW)) ? Number(model.defW) : Math.round((model.widths.length - 1) / 2);
            state.w = Math.max(0, Math.min(preferred, model.widths.length - 1));
            state.wValue = model.widths[state.w];
            widthSlider.min = String(model.widths[0]);
            widthSlider.max = String(model.widths[model.widths.length - 1]);
            widthSlider.step = '1';
            widthSlider.value = String(state.wValue);
            setScale('width', model.widths);
          } else {
            state.w = 0;
            state.wValue = model.width;
            if (widthFixedVal) widthFixedVal.textContent = mm(model.width);
          }

          if (!isGrid) {
            state.load = model.defLoad || 0;
            loadButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === state.load)));
          }

          if (lengthSlider) {
            const preferred = Number.isFinite(Number(model.defL)) ? Number(model.defL) : Math.round((model.lengths.length - 1) / 2);
            state.l = Math.max(0, Math.min(preferred, model.lengths.length - 1));
            state.lValue = model.lengths[state.l];
            lengthSlider.min = String(model.lengths[0]);
            lengthSlider.max = String(model.lengths[model.lengths.length - 1]);
            lengthSlider.step = '1';
            lengthSlider.value = String(state.lValue);
            setScale('length', model.lengths);
          }
          render();
        };

        modelButtons.forEach((button) => button.addEventListener('click', () => setModel(button.dataset.spModelKey)));
        loadButtons.forEach((button, index) => button.addEventListener('click', () => {
          state.load = index;
          loadButtons.forEach((other, otherIndex) => other.setAttribute('aria-pressed', String(otherIndex === index)));
          render();
        }));
        if (widthSlider) widthSlider.addEventListener('input', () => {
          const model = priceData.models[state.key];
          state.wValue = Number(widthSlider.value);
          state.w = priceBandIndex(model.widths, state.wValue);
          render();
        });
        if (lengthSlider) lengthSlider.addEventListener('input', () => {
          const model = priceData.models[state.key];
          state.lValue = Number(lengthSlider.value);
          state.l = priceBandIndex(model.lengths, state.lValue);
          render();
        });
        if (boxEnabled) boxEnabled.addEventListener('change', () => { if (boxConfig) boxConfig.hidden = !boxEnabled.checked; render(); });
        [boxMaterial, boxWidth, boxDepth, ceiling, ledType, ledLength].forEach((control) => { if (control) control.addEventListener('change', render); });
        if (ledQty) ledQty.addEventListener('input', render);
        sensorInputs.forEach((input) => input.addEventListener('change', render));
        const addonPanels = [...calc.querySelectorAll('[data-sp-addon-panel]')];
        addonPanels.forEach((panel) => panel.addEventListener('toggle', () => {
          if (!panel.open) return;
          addonPanels.forEach((other) => { if (other !== panel) other.open = false; });
        }));

        const quoteButton = calc.querySelector('[data-sp-quote]');
        if (quoteButton) quoteButton.addEventListener('click', () => {
          const message = najdi('textarea[name="contact[body]"]');
          if (message) {
            const addonText = out('addons-desc')?.textContent || 'Bez doplnkov z kalkulačky.';
            const summary = `Mám záujem o ${out('model').textContent}, rozmer ${out('size').textContent}, krytá plocha ${out('area').textContent}, zaťaženie ${out('load').textContent}. Konštrukcia: ${out('base-price').textContent}. Doplnky: ${addonText}. Cena zostavy vrátane montáže: ${out('price').textContent}.`;
            message.value = message.value.trim() ? `${message.value.trim()}\n\n${summary}` : `${summary}\n\nObec realizácie: `;
            message.dispatchEvent(new Event('input', { bubbles: true }));
          }
          const target = najdi('#sp-dopyt');
          if (target) scrollToSection(target);
          window.setTimeout(() => { if (message) message.focus({ preventScroll: true }); }, reducedMotion ? 0 : 700);
        });

        setModel(state.key);
      }

      /* -------------------------------------------- carport realization photo swap */
      const galleryRotator = root.querySelector('[data-sp-gallery-rotator]');
      if (isCarport && galleryRotator && !reducedMotion) {
        const image = galleryRotator.querySelector('[data-sp-gallery-swap]');
        const data = galleryRotator.querySelector('[data-sp-gallery-images]');
        let images = [];
        try { images = JSON.parse(data?.textContent || '[]'); } catch (error) { images = []; }
        let galleryIndex = 0;
        let galleryTimer = null;
        let galleryPaused = false;
        const preload = (src) => { if (!src) return; const img = new Image(); img.src = src; };
        const showGalleryImage = (nextIndex) => {
          if (!image || images.length < 2) return;
          galleryIndex = (nextIndex + images.length) % images.length;
          preload(images[(galleryIndex + 1) % images.length]);
          image.classList.add('is-switching');
          window.setTimeout(() => {
            image.src = images[galleryIndex];
            image.classList.remove('is-switching');
          }, 180);
        };
        const startGallery = () => {
          window.clearInterval(galleryTimer);
          galleryTimer = window.setInterval(() => { if (!galleryPaused && !document.hidden) showGalleryImage(galleryIndex + 1); }, 6500);
        };
        galleryRotator.addEventListener('mouseenter', () => { galleryPaused = true; });
        galleryRotator.addEventListener('mouseleave', () => { galleryPaused = false; });
        galleryRotator.addEventListener('focusin', () => { galleryPaused = true; });
        galleryRotator.addEventListener('focusout', () => { galleryPaused = false; });
        preload(images[1]);
        startGallery();
      }

      /* ------------------------------------------------ accessories carousel */
      const acc = root.querySelector('[data-sp-acc]');
      if (acc) {
        const slides = [...acc.querySelectorAll('[data-sp-acc-slide]')];
        const dotsWrap = root.querySelector('[data-sp-acc-dots]');
        let accIndex = 0;
        const showAcc = (index) => {
          accIndex = (index + slides.length) % slides.length;
          slides.forEach((slide, slideIndex) => { slide.hidden = slideIndex !== accIndex; });
          dots.forEach((dot, dotIndex) => dot.setAttribute('aria-current', String(dotIndex === accIndex)));

        };
        const dots = slides.map((slide, index) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.setAttribute('role', 'tab');
          dot.setAttribute('aria-label', slide.dataset.spAccTitle || `Doplnok ${index + 1}`);
          dot.addEventListener('click', () => showAcc(index));
          if (dotsWrap) dotsWrap.appendChild(dot);
          return dot;
        });
        const prev = root.querySelector('[data-sp-acc-prev]');
        const next = root.querySelector('[data-sp-acc-next]');
        if (prev) prev.addEventListener('click', () => showAcc(accIndex - 1));
        if (next) next.addEventListener('click', () => showAcc(accIndex + 1));
        if (dotsWrap) dotsWrap.addEventListener('keydown', (event) => {
          if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
          event.preventDefault();
          const nextIndex = accIndex + (event.key === 'ArrowRight' ? 1 : -1);
          showAcc(nextIndex);
          dots[(nextIndex + slides.length) % slides.length].focus({ preventScroll: true });
        });
        showAcc(0);
      }

      const parallaxItems = isCarport ? [...root.querySelectorAll('[data-sp-parallax]')] : null;
      /* ------------------------------------------- pergola configurator (bio) */
      // The detailed price list sits behind a switch. This must respond even before
      // the configurator has lazily booted, so it is wired here rather than inside it.
      const cfgSectionEl = root.querySelector('.sp-cfg');
      if (cfgSectionEl) {
        cfgSectionEl.addEventListener('click', (event) => {
          const tab = event.target.closest('[data-sp-cfg-tab]');
          if (!tab) return;
          cfgSectionEl.querySelectorAll('[data-sp-cfg-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === tab)));
          /* Počet krokov sa počíta až vnútri konfigurátora, sem nedosiahne —
             prepnutie na Kalkuláciu preto padalo na „STEPS is not defined“ a
             záložka nerobila nič. Cieľ sa berie rovno z lišty krokov: posledný
             krok je súhrn s rozpisom ceny, prvý je začiatok konfigurácie.
             Zároveň to prežije akúkoľvek zmenu počtu krokov. */
          const kroky = [...root.querySelectorAll('.sp-rail [data-sp-goto]')];
          const go = tab.dataset.spCfgTab === 'quote' ? kroky[kroky.length - 1] : kroky[0];
          if (go) go.click();
        });
      }

      const calcSwitch = root.querySelector('[data-sp-show-calc]');
      const pricingSection = root.querySelector('[data-sp-pricing]');
      if (calcSwitch && pricingSection) {
        calcSwitch.addEventListener('click', () => {
          const open = pricingSection.hidden;
          pricingSection.hidden = !open;
          calcSwitch.setAttribute('aria-expanded', String(open));
          calcSwitch.textContent = open ? 'Skryť podrobný cenník' : 'Zobraziť podrobný cenník';
          if (open) pricingSection.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        });
      }

      const cfgRoot = root.querySelector('[data-sp-cfg]');
      const cfgDataNode = root.querySelector('[data-sp-bio-data]');
      // Nothing here runs on page load. The payload is only parsed and the SVG only
      // built once the configurator is close to the viewport, so it costs the rest
      // of the page nothing in main-thread time or Largest Contentful Paint.
      const bootConfigurator = () => {
      let BIO = null;
      if (cfgRoot && cfgDataNode) { try { BIO = JSON.parse(cfgDataNode.textContent); } catch (error) { BIO = null; } }
      /* Koverta pre 3 autá (9 × 6 m, realizácia Klokočov, pokyn majiteľa
         17. 12. 2026): cenník má len hĺbku 6 m, preto nie je v obdĺžnikovej
         tabuľke `widths × lengths`, z ktorej sa generujú produkty a stránky
         rozmerov. Do posuvníka sa pridá až tu — ostatné hĺbky dostanú
         prázdnu bunku a hĺbka sa pri tejto šírke zamkne na 6 m. */
      if (BIO && BIO.models) Object.keys(BIO.models).forEach((key) => {
        const m = BIO.models[key], t = m && m.kvTriAuta;
        if (!t || !Array.isArray(m.widths) || m.widths.indexOf(t.w) > -1) return;
        m.widths.push(t.w);
        (m.prices || []).forEach((row, li) => row.push(m.lengths[li] === t.l ? t.cena : null));
        m.maxW = Math.max(Number(m.maxW) || 0, t.w);
      });
      let REF = null;
      let refIdx = 0;
      const refNode = root.querySelector('[data-sp-ref-photos]');
      if (refNode) { try { REF = JSON.parse(refNode.textContent); } catch (error) { REF = null; } }

      if (cfgRoot && BIO) {
        /* Kroky. Prístrešok Koverta má jeden tvar a jeden model, takže úvodný
           krok s výberom riešenia odpadá a sprievodca má o jeden krok menej. */
        const ONE_MODEL = Boolean(BIO.singleModel);
        /* Voliteľné prevedenia, ktoré nemenia tvar konštrukcie: kotvenie,
           odkvap a podobne. Soltec ich nemá, takže pole ostáva prázdne. */
        const PICKS = Array.isArray(BIO.picks) ? BIO.picks : [];
        /* Voľba, ktorá mení rozmerovú mriežku aj geometriu (počet stĺpov),
           patrí ku kroku s veľkosťou, nie medzi doplnky. */
        const PICKS_ROZMER = PICKS.filter((g) => g.krok === 'rozmer');
        const PICKS_DOPLNKY = PICKS.filter((g) => g.krok !== 'rozmer');
        /* Odkvap kreslíme, keď ho stránka má a zákazník ho neodopol. */
        const maOdkvap = () => Boolean(BIO.gutter) && (model().roofKit === 'koverta' || state.picks.odkvap !== 'nie');
        const RAIL = ONE_MODEL ? [
          ['1', 'Rozmer', 'Rozmer'],
          ['2', 'Farba', 'Farba'],
          ['3', 'Boky', 'Boky'],
          ['4', 'Doplnky', 'Doplnky'],
          ['5', 'Súhrn', 'Súhrn']
        ] : [
          ['1', 'Umiestnenie', 'Miesto'],
          ['2', 'Rozmer a model', 'Rozmer'],
          ['3', 'Strecha a farby', 'Strecha'],
          ['4', 'Boky', 'Boky'],
          ['5', 'Doplnky', 'Doplnky'],
          ['6', 'Súhrn', 'Súhrn']
        ];
        const STEPS = RAIL.length;
        const STEP_NAMES = RAIL.map((r) => r[1]);
        /* Model sa vyberá až po veľkosti. Keď stál pred ňou, zákazník si
           vyberal z názvov — a z dvoch názvov, ktoré mu nič nehovoria, si
           vezme ten lacnejší, nie ten, ktorý jeho rozmer unesie. Po zadaní
           rozmeru je pri každom modeli vidieť, či ten rozmer vôbec dosiahne
           a čo pri ňom stojí, takže sa vyberá z čísel, nie z mien. */
        const STEP_MAP = ONE_MODEL
          ? { 1: 0, 2: 0, 3: 1, 4: 3, 5: 2, 6: 4, 7: 5 }
          : { 1: 1, 2: 2, 3: 2, 4: 4, 5: 3, 6: 5, 7: 6 };

        /* Standalone GitHub Pages builds made before the guided-flow redesign
           still contain the original seven small steps. Upgrade that markup in
           place so the same production script can serve Shopify and the public
           customer link without maintaining two configurators. */
        const normalizeLegacySteps = () => {
          const rail = cfgRoot.querySelector('.sp-rail');
          if (!rail || rail.querySelectorAll('[data-sp-goto]').length === STEPS) return;
          rail.innerHTML = RAIL
            .map(([n, title, label], i) => `<button type="button" data-sp-goto="${n}" aria-current="${i === 0}" title="${title}"><i>${n}</i><span>${label}</span></button>`).join('');
          /* Doplnky mali vlastný panel (6), ale delili krok s výberom bokov —
             boli až pod celým zoznamom výplní. Dostávajú vlastný krok. */
          cfgRoot.querySelectorAll('.sp-step[data-sp-stepno]').forEach((panel) => {
            const oldStep = Number(panel.dataset.spStepno);
            const nextStep = STEP_MAP[oldStep];
            /* Prístrešok Koverta je jeden výrobok v jednom tvare, takže kroky
               s výberom riešenia a modelu nemajú čo ponúknuť — zmiznú celé,
               nie sú len skryté. */
            if (!nextStep) { if (ONE_MODEL) panel.remove(); return; }
            panel.dataset.spStepno = String(nextStep);
            const badge = panel.querySelector('.sp-step__n');
            if (badge && !ONE_MODEL && oldStep === 2) badge.remove();
            else if (badge) badge.textContent = String(nextStep);
          });
          const cap = cfgRoot.querySelector('[data-sp-stepcap]');
          const name = cfgRoot.querySelector('[data-sp-stepname]');
          if (cap) cap.textContent = 'Krok 1 z ' + STEPS;
          if (name) name.textContent = STEP_NAMES[0];
        };
        /* Model ide v spoločnom kroku PRED rozmer. Za rozmerom bol pod
           okrajom panela a zákazníci ho preskakovali (pokyn majiteľa,
           17. 12. 2026) — a model určuje, aké rozmery sa vôbec dajú. */
        const modelPanelAfterSize = () => {
          if (ONE_MODEL) return;
          const modely = cfgRoot.querySelector('[data-sp-models]');
          const sirka = cfgRoot.querySelector('[data-sp-width-slider]');
          if (!modely || !sirka) return;
          const panelModel = modely.closest('.sp-step');
          const panelRozmer = sirka.closest('.sp-step');
          if (!panelModel || !panelRozmer || panelModel === panelRozmer) return;
          if (panelModel.dataset.spStepno !== panelRozmer.dataset.spStepno) return;
          panelRozmer.before(panelModel);
        };
        normalizeLegacySteps();
        modelPanelAfterSize();
        /* Ako sa nástroj ovláda — dole pod krokmi a zavreté. Kto to potrebuje,
           rozklikne; kto nie, nepríde kvôli návodu o miesto na obrazovke. Pri
           ňom sedí aj odkaz na autorov 3D modelov: patrí medzi vysvetlivky,
           nie na viditeľné miesto stránky. */
        const buildHowto = () => {
          const rail = cfgRoot.querySelector('.sp-rail');
          const kolona = rail && rail.parentNode;
          if (!kolona || kolona.querySelector('[data-sp-howto]')) return;
          const d = document.createElement('details');
          d.className = 'sp-howto';
          d.dataset.spHowto = '';
          d.innerHTML = '<summary>Ako sa to ovláda</summary>'
            + '<ul>'
            + '<li><b>Otáčanie</b>: ťahajte myšou alebo prstom po modeli; šípky robia to isté, kláves Home vráti pohľad na začiatok.</li>'
            + '<li><b>Priblíženie</b>: koliesko myši, dva prsty, klávesy + a −, alebo tlačidlo Priblížiť na modeli.</li>'
            + '<li><b>Vybavenie</b>: karta v ľavom dolnom rohu modelu ukáže pod prístreškom auto alebo posedenie, aby bolo vidieť, koľko miesta ostane.</li>'
            + (BIO.page === 'koverta' || BIO.page === 'zahrada'
              ? '<li><b>Cena</b>: mení sa pri každej voľbe. Je orientačná a zahŕňa DPH, dopravu aj montáž. Položky na nacenenie potvrdíme v ponuke.</li>'
              : '<li><b>Cena</b>: mení sa pri každej voľbe. Je orientačná, bez DPH, za konštrukciu podľa cenníka výrobcu. Doprava a montáž sú v konečnej ponuke vždy zahrnuté.</li>')
            + '<li><b>Väčší rozmer</b>: keď „+“ narazí na hranicu, konfigurátor prepne na väčší model, ak ho výrobca má; inak rozmer nacenime na mieru.</li>'
            + '<li><b>Poslať a zdieľať</b>: pod cenou pošlete hotovú zostavu do dopytu alebo skopírujete odkaz, ktorý si zapamätá model, rozmer aj farbu.</li>'
            + '<li><a href="' + kvAdresa('modely', '../pouzite-modely/') + '" target="_blank" rel="noopener">Autori 3D modelov</a> áut a posedenia v scéne.</li>'
            + '</ul>';
          kolona.appendChild(d);
        };
        buildHowto();

        const NS = 'http://www.w3.org/2000/svg';
        const money = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 0 });
        const area1 = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 1 });
        const mm = (v) => `${money.format(v)} mm`;
        const svgEl = (name, attrs) => {
          const node = document.createElementNS(NS, name);
          for (const key in attrs) node.setAttribute(key, attrs[key]);
          return node;
        };
        // Shade a hex colour towards white (amt > 0) or black (amt < 0).
        /* a fixed hash, so a board keeps its tone from one render to the next */
        const grain = (i) => { const s = Math.sin(i * 12.9898 + 4.137) * 43758.5453; return s - Math.floor(s); };
        const LARCH = '#c09765';
        const COURSE = 88;     // lamela 20 × 70 mm a medzera 20 mm (cenník 2026, str. 78)
        /* Jedna stena rombového smrekovca má 33 radov a šesť plôch na rad —
           tieň, dva skosy, líce a dve kresby dreva — a stojí za to. Šestnásť
           posuvných krídel cez deväť metrov je päťsto radov a tri tisíc plôch;
           maliarske triedenie je na nich kvadratické a jeden ťah posuvníkom
           trval sekundy. Preto dosky s pribúdajúcim počtom rednú: plný profil,
           kým je rozpočet, potom len tieň a líce, a nakoniec jedna plocha na
           rad. Pri deviatich metroch sú od seba na obrazovke dva pixely. */
        /* Úroveň musí byť pre celú stenu jedna. Miešať profilované a ploché
           dosky vedľa seba vyzerá presne ako chyba výroby, čomu sa vyhýbame,
           takže sa rozhoduje dopredu z počtu radov, ktoré celá zostava bude
           potrebovať — nie priebežne, ako sa míňa rozpočet. */
        let cladLevel = 2;         // 2 plný profil, 1 tieň a líce, 0 jedna plocha
        let cladStride = 1;
        const ALU_COURSE = 54; // "alu slat 10/50 mm"
        /* Lamelová stena Koverta. Na fotkách realizácií je to rad vodorovných
           lamiel s medzerou, cez ktorú vidno konštrukciu za ňou — nie plná
           doska. Kreslí sa preto po jednej lamele ako telesu a medzera ostáva
           prázdna; plnou plochou s nakreslenými čiarami by sa stena zavrela
           a spoza nej by prestalo byť vidieť. */
        /* Podľa majiteľa (10/2026): stena má 16 vodorovných lamiel 100 × 25 mm
           (výška × hĺbka) s medzerou 25 mm, teda rozteč 125 mm. Rad 16 lamiel
           meria 1 975 mm; stena začína 150 mm nad zemou. Keď je prístrešok
           nižší, rad sa oreže zhora, viac ako 16 lamiel sa nekreslí. */
        const KV_SLAT = { pitch: 125, vyska: 100, hrubka: 25, od: 150, po: 2400, zapust: 15, kusov: 16 };
        const KV_TONE = { drevo: '#a8845c', wpc: '#7c6a5c' };
        /* the tone of the board at a given height, the same on every face */
        /* Materiál sa nesmie hádať z odtieňa. Červený, hnedý aj béžový lak je
           „teplý" rovnako ako drevo a hliníkový stĺp potom dostal kresbu
           dreva; biely rám zas prešiel ako strešný panel a stratil lesk aj
           hrany. Kto farbu vyrobí, ten ju sem aj zapíše. */
        const dreveneTony = new Set();
        const lakoveTony = new Set();
        const boardTone = (k, hex) => {
          /* Larch varies board to board, but not as much as a random spread
             suggests - a wide swing reads as noise rather than timber. */
          const g = (grain(k) + grain(k + 97)) / 2;
          const ton = shade(hex || LARCH, (g - 0.5) * 0.22);
          dreveneTony.add(ton);
          return ton;
        };

        const shade = (hex, amt) => {
          const source = String(hex || '#000000');
          const n = source.charAt(0) === '#' ? parseInt(source.slice(1), 16) : 0;
          const rgb = source.charAt(0) === '#' ? [(n >> 16) & 255, (n >> 8) & 255, n & 255]
            : (source.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
          const mix = (c) => Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt));
          const r = mix(rgb[0] || 0), g = mix(rgb[1] || 0), b = mix(rgb[2] || 0);
          const ton = `rgb(${r},${g},${b})`;
          if (lakoveTony.has(source)) lakoveTony.add(ton);
          return ton;
        };

        /* Výplne bokov sú Soltec cenník. Prístrešky Koverta majú vlastné —
           lamely z dreva alebo hliníka — a nič iné. Zoznam preto smie
           prísť z dát stránky; keď nepríde, ostáva Soltec. */
        const SOLTEC_SIDE_OPTS = [
          { id: 'open',  label: 'Otvorená',                     note: 'bez výplne' },
          { id: 'zip',   label: 'ZIP roleta K130',              note: 'podľa šírky' },
          { id: 'h50l',  label: 'Posuvné panely H50, drevo',   note: 'podľa rozmeru' },
          { id: 'h50a',  label: 'Posuvné panely H50, hliník',  note: 'podľa rozmeru' },
          { id: 'fi30',  label: 'Stena ISO 3, izolačný panel 30 mm', note: 'podľa plochy' },
          { id: 'fw25',  label: 'Stena WOOD, sibírsky smrekovec',  note: 'podľa plochy' },
          /* L44-ES a L44-ALU 20/20 tu boli ako bočné steny, ale v cenníku nie
             sú steny: sú to plášte lopy — „LOPA / L44-ES", „LOPA / L44-ALU
             20/20" — a účtujú sa ako celý zadný box daného rozmeru, nie na
             bežný meter steny. Cenník pevných stien pozná dve: FW25 zo
             sibírskeho smrekovca do 4 m a FI30 z ISO panela do 6 m. Na
             terasách a pergolách L44 v cenníku 2026 nie je vôbec. Ostávajú
             teda tam, kam patria — medzi prevedenia boxu. */
          { id: 'e300',  label: 'Brisoleje E300',                    note: 'podľa plochy' },
          /* Sklenené panely zatiaľ nemontujeme (majiteľ, 18. 11. 2026). V ponuke
             ostávajú ako „Čoskoro“: vlastná skupina na konci zoznamu, iná
             farba, do ceny sa nerátajú a v súhrne stojí „čoskoro“. */
          { id: 'g1',    label: 'Sklenené posuvné panely G1',   note: 'čoskoro v ponuke', coskoro: true },
          { id: 'g2',    label: 'Sklenené skladacie panely G2', note: 'čoskoro v ponuke', coskoro: true }
        ];
        const SIDE_OPTS = (Array.isArray(BIO.sideOpts) && BIO.sideOpts.length)
          ? BIO.sideOpts : SOLTEC_SIDE_OPTS;
        /* Strany sú v kreslení viazané na osi: „rear/front“ bežia pozdĺž
           dĺžky, „left/right“ cez šírku. Pri prístreškoch Koverta sa auto
           zaparkuje do hĺbky, takže tá istá strana má pre zákazníka iný názov.
           Preberá sa z dát, geometria sa nehýbe. */
        const SIDE_LABEL = Object.assign(
          { front: 'Predná', rear: 'Zadná', left: 'Ľavá', right: 'Pravá' }, BIO.sideLabel || {});
        const SIDE_LOCATIVE = Object.assign(
          { front: 'prednej', rear: 'zadnej', left: 'ľavej', right: 'pravej' }, BIO.sideLocative || {});
        /* the ones with a motor or a track; the rest are fixed walls */
        const SIDE_MOVES = { zip: 'roleta', g1: 'panely', g2: 'panely', h50l: 'panely', h50a: 'panely' };
        /* Výplň → materiál lamely. Prázdne pri Soltecu, takže sa tam nič nemení. */
        const KV_MAT = BIO.sideMat || {};
        /* Five factory duotone ISO-panel combinations listed on page 41 of the
           2026 Soltec price book. Top and soffit are one catalogue option, not
           two independent pickers: keeping them paired prevents configurations
           the manufacturer does not offer. These are panel factory colours,
           not powder-coated structural colours. */
        const ROOF_FINISHES = [
          { top: 'RAL 9002', bottom: 'RAL 9002', topHex: '#d7d5c8', bottomHex: '#d7d5c8' },
          { top: 'RAL 9006', bottom: 'RAL 9002', topHex: '#a7aaa8', bottomHex: '#d7d5c8' },
          { top: 'RAL 7016', bottom: 'RAL 9002', topHex: '#383e42', bottomHex: '#d7d5c8' },
          { top: 'RAL 9002', bottom: 'RAL 9006', topHex: '#d7d5c8', bottomHex: '#a7aaa8' },
          { top: 'RAL 9002', bottom: 'RAL 7016', topHex: '#d7d5c8', bottomHex: '#383e42' }
        ];
        /* Krytina strechy modelu G. Cenník 2026, strany 60 a 61, ju vedie ako
           dva typy strechy: MODEL 1 sklenená na nosnom profile K75 z
           vrstveného kaleného skla 66.2 a MODEL 2 zelená na sekundárnom
           profile R100 — hliníkový plech a na ňom celý systém zelenej strechy.
           Obidve nesú vetu „CENA SE DOLOČI POSAMEZNO ZA VSAK PROJEKT", takže
           cenu k nim cenník nedáva a konfigurátor si ju nesmie vymyslieť:
           ponúka voľbu, cenu nemení a povie, že sa oceňuje na projekt.
           Rozteč sekundárnych profilov v cenníku je pri obidvoch 900 mm do
           60 kg/m², 600 mm do stredného stupňa a 300 mm pri najvyššom, kde
           stĺpy stoja na najviac 3 m. Strop zaťaženia sa líši: sklo 140 a 240,
           zelená 120 a 200 kg/m². */
        const ROOF_SKINS = [
          { id: 'glass', label: 'Sklo', sec: 'K75', caps: '60, 140 a 240 kg/m²',
            about: 'Vrstvené kalené sklo 66.2.',
            topHex: 'rgba(203,222,231,.46)', bottomHex: 'rgba(219,233,239,.34)',
            chipTop: '#cbdee7', chipLow: '#8fa3ad' },
          { id: 'green', label: 'Zelená strecha', sec: 'R100', caps: '60, 120 a 200 kg/m²',
            about: 'Hliníkový plech a na ňom celý systém zelenej strechy.',
            topHex: '#5d7350', bottomHex: '#b4b8b6',
            chipTop: '#5d7350', chipLow: '#b4b8b6' }
        ];
        /* Krytina tretia: ISO panel. Cenník ju vedie ako krytinu tejto rodiny
           spolu so sklom a zelenou strechou — „ISO panel 3 cm, laminirano
           kaljeno steklo ali zelena streha" — ale nie je to voľba: modely F
           ju majú napevno a modely G ju nemajú. Krok s krytinou ju preto
           ukazuje ako danú, nie ako tlačidlo; bez toho vyzeral zoznam krytín
           tak, že ISO panel neexistuje. Vrch a spodok panela sa vyberá o kus
           vyššie, medzi farbami. */
        const ROOF_FIXED = { id: 'iso', label: 'ISO panel 30 mm', sec: 'integrovaný spád 2 %',
          caps: 'podľa modelu', about: 'Sendvičový panel s 30 mm izoláciou proti prehriatiu aj hluku dažďa.' };

        /* The blade cannot swing past the point where its tips break out
           through the section: arcsin(170/200) for a 200 blade in a 170
           profile. Everything between shut and there is one continuous run. */
        const LOUVER_MAX = (beam, bw) => Math.asin(Math.min(1, (beam * 0.94) / (bw || 200)));
        /* Zatvorené lamely majú tvoriť jednu rovnú plochu — zhora aj zdola.
           Predtým si každá nechávala pár stupňov, aby sa v jednej rovine
           neprekrývali: prekryté vodorovné plochy maliarske triedenie nevie
           zoradiť, delilo ich na kusy a ich počet sa medzi snímkami hádzal zo
           100 na 160, čo na obrazovke vyzeralo ako poskakovanie. Tie stupne
           však bolo vidieť — zatvorená strecha bola pílovitá. Rieši sa to
           opačne, nižšie pri kreslení: pri dosadnutí sa prekrytie stiahne na
           nulu a lamely sa poskladajú vedľa seba. Niet čo triediť, a plocha
           je rovná. */
        const LOUVER_MIN_T = 0;
        const louverAngle = (beam, bw, t) => LOUVER_MAX(beam, bw) * (LOUVER_MIN_T + (1 - LOUVER_MIN_T) * t);
        const LOUVER_STOPS = [
          { t: 0, label: 'Zatvorené' },
          { t: 0.84, label: 'Polotieň' },
          { t: 1, label: 'Otvorené' }
        ];

        const state = {
          model: BIO.order[0],
          /* Prestrešenie terasy a vstupu sa takmer vždy kotví do fasády:
             vzadu stena, stĺpy len vpredu. Samostatne stojaca konštrukcia so
             stĺpmi na oboch stranách je typická pre prístrešok pre auto —
             pri terase pôsobila ako chyba. Ostatné modely začínajú ako doteraz. */
          placement: BIO.page === 'canopy' && (BIO.placements || []).some((p) => p.id === 'tip2') ? 'tip2' : 'tip1',
          width: 0, length: 0, widthValue: null, lengthValue: null, height: 2500,
          louverT: 0.84,          // 0 shut, 1 as far open as the section allows
          /* Poradie v palete je majiteľovo a začína bielou; predvolený odtieň
             konštrukcie to však nie je. Antracit je to, čo sa najčastejšie
             objednáva aj to, na čom je konštrukcia vôbec vidieť, tak sa vyberá
             podľa kódu, nie podľa poradia v zozname. */
          frameColor: BIO.colors.find((c) => c.ral === 'RAL 7016') || BIO.colors[0],
          louverColor: BIO.colors.find((c) => c.ral === 'RAL 9016') || BIO.colors[0],
          roofFinish: 0,
          roofSkin: 0,          // krytina strechy G: 0 sklo, 1 zelená
          kvStrecha: 'trapez',  // Koverta záhradný: trapéz alebo sendvičový panel
          sides: { front: 'open', rear: 'open', left: 'open', right: 'open' },
          sideColor: null,
          activeSide: 'front',
          sideOpen: { front: 0, rear: 0, left: 0, right: 0 },   // 0 shut, 1 run back
          car: null,              // which car stands under it, or none
          extras: {},                                          // id -> quantity
          extrasOpen: {},                                       // which lists are unfolded
          led: 0,
          anchor: 'none',
          box: { on: false, w: 0, d: 0, fin: 'iso' },
          ceiling: 'none',
          ledSet: { on: false, type: 'warm', len: 1, qty: 2 },
          sensors: { wind: false, rain: false, temp: false, snow: false, presence: false },
          /* Predvolené prevedenie je prvá možnosť každej skupiny. */
          picks: PICKS.reduce((acc, g) => { acc[g.id] = g.opts[0] && g.opts[0].id; return acc; }, {})
        };

        const model = () => BIO.models[state.model];
        /* The blade the model is actually built from. Five of the six are
           "200 x NN mm" and the 240/60 is "270 x 60 mm", and the length lists
           agree: they step by 183 on a 200 blade and by 253 on a 270, which is
           the same 17 mm lap the blades close on either way. Drawing every one
           of them 200 wide left the 240/60 with a 53 mm gap between blades
           that could never shut, and let it swing a full 90 degrees because
           the swing was measured against a 200 blade too. */
        const louverSize = () => {
          const m = model();
          const nums = String(m.louver || '').match(/\d+/g) || [];
          const pitch = (m.lengths && m.lengths.length > 1) ? m.lengths[1] - m.lengths[0] : 0;
          const w = nums.length > 1 ? Number(nums[0]) : (pitch ? pitch + 17 : 200);
          const t = nums.length ? Number(nums[nums.length - 1]) : 24;
          return { w: w || 200, t: t || 24 };
        };
        const isLoad = () => model().type === 'load';
        /* Rozmery v cenníku Soltec sú horné hranice: stĺpec 4300 je
           najväčšia šírka modelu, riadok dĺžky je počet lamiel. Rozmer medzi
           dvoma hodnotami sa preto platí podľa najbližšej väčšej — predtým sa
           bral menší riadok aj stĺpec a napr. SL 170/36 so šírkou 3200 mm
           stál ako pergola široká 3000 mm. Presná hodnota ostáva sama sebou. */
        const dimensionBandIndex = (values, value) => {
          if (!Array.isArray(values) || !values.length) return 0;
          const target = Number(value);
          for (let i = 0; i < values.length; i += 1) {
            if (target <= values[i] + 0.5) return i;
          }
          return values.length - 1;
        };
        /* Rozmer na mieru (návrh 12/2026): napísané číslo, ktoré nie je
           v katalógu. Model sa natiahne presne naň, cena sa neprepočíta —
           ide „na nacenenie“ a dopyt nesie príznak na mieru. Posuvník
           a katalógové tlačidlá rozmer na mieru zrušia. */
        const naMieruW = () => (state.naMieru && Number.isFinite(state.naMieru.w) && !isLoad()) ? state.naMieru.w : null;
        const naMieruL = () => (state.naMieru && Number.isFinite(state.naMieru.l)) ? state.naMieru.l : null;
        const jeNaMieru = () => naMieruW() != null || naMieruL() != null;
        const widthMM = () => naMieruW() != null ? naMieruW() : (isLoad()
          ? model().width
          : (Number.isFinite(state.widthValue) ? state.widthValue : model().widths[state.width]));
        const lengthMM = () => naMieruL() != null ? naMieruL() : (Number.isFinite(state.lengthValue)
          ? state.lengthValue
          : model().lengths[state.length]);
        /* SL is priced by load alone and G by load and size together, so the
           list of loads is not the same thing as the fixed-width SL layout. */
        /* Cars, to give the span a size the eye can read. The sections are
           real vehicle data - half-width, roof line and sill at each station
           along the length, with the wheel arches showing as a sill that rises.
           They arrived as a Three.js builder, which is no use here: this stage
           is a hand-written SVG projection with no scene, no meshes and nothing
           to dispose. The tables were the valuable half and they check out to
           the millimetre against each car's own overall dimensions. */
        const CARS = {"octavia":{"name":"Škoda Octavia Combi IV","length":4689,"width":1829,"height":1468,"wheel":660,"fa":900,"ra":3586,"hex":"#3d4750","s":[[0,670,610,200,0],[0.035,770,710,180,0],[0.08,830,780,160,0],[0.14,880,840,150,0],[0.192,915,890,280,0],[0.27,905,960,150,0],[0.34,840,1210,150,1],[0.41,770,1440,150,1],[0.5,760,1468,150,1],[0.62,760,1460,150,1],[0.72,770,1445,150,1],[0.765,915,1435,280,1],[0.84,860,1410,150,1],[0.9,840,1220,170,1],[0.95,870,990,220,0],[0.985,810,840,290,0],[1,690,720,340,0]]},"mustang":{"name":"Ford Mustang Shelby GT500","length":4780,"width":1950,"height":1380,"wheel":680,"fa":950,"ra":3670,"hex":"#6e2229","s":[[0,740,540,130,0],[0.04,840,660,120,0],[0.09,910,750,115,0],[0.16,950,820,115,0],[0.199,975,860,280,0],[0.31,940,930,120,0],[0.37,880,1120,120,1],[0.44,790,1360,120,1],[0.52,770,1380,120,1],[0.62,780,1330,120,1],[0.72,830,1180,120,1],[0.768,975,1060,280,0],[0.85,950,1020,130,0],[0.92,920,1090,200,0],[0.965,890,920,260,0],[1,780,760,310,0]]},"caddy":{"name":"Volkswagen Caddy 5","length":4500,"width":1855,"height":1798,"wheel":650,"fa":870,"ra":3625,"hex":"#b0b7bd","s":[[0,700,670,220,0],[0.045,810,790,190,0],[0.09,870,870,170,0],[0.15,910,980,160,0],[0.193,928,1040,290,0],[0.245,910,1110,160,0],[0.31,870,1450,160,1],[0.38,830,1760,160,1],[0.48,820,1798,160,1],[0.6,820,1795,160,1],[0.72,820,1790,160,1],[0.806,928,1785,290,1],[0.89,840,1775,160,1],[0.945,850,1480,210,1],[0.98,840,1020,280,0],[1,760,790,350,0]]}};
        const CAR_ORDER = ['octavia', 'mustang', 'caddy'];
        /* A bay is 2,5 m; the count follows the width, up to three abreast. */
        const carCount = () => {
          if (BIO.page === 'koverta' && !jeNaMieru()) {
            const tri = model().kvTriAuta;
            if (tri && widthMM() === tri.w && lengthMM() === tri.l) return 3;
            return widthMM() >= 5600 ? 2 : 1;
          }
          return Math.max(1, Math.min(3, Math.floor(widthMM() / 2500)));
        };
        /* The shortest F is 3 m long - an entrance canopy, not a car shelter -
           and no car is shorter than 4,5 m. Offering one there would draw a
           car sticking half out of the roof, so the choice only appears where
           the structure can actually take one. */
        /* Zadný box zaberá koniec prístrešku, takže auto má na státie len to,
           čo zostane za ním. Bez tohto sa 4,7 m dlhé auto vykreslilo do
           prístrešku s 2,7 m boxom a prešlo cez jeho stenu. */
        const boxDepthMM = () => {
          if (!state.box || !state.box.on) return 0;
          const bp = boxPrice();
          return bp ? Math.min(bp.d, lengthMM()) : 0;
        };
        const clearLengthMM = () => lengthMM() - boxDepthMM();
        /* Úsek strany, ktorý zaberá zadný box: stojí na začiatku dĺžky (x od 0)
           pri zadnej hrane (y od 0). Roleta, panel či stena sa na tento úsek
           nekreslia ani neúčtujú — inak stáli v tej istej rovine ako stena
           boxu a obe plochy sa kreslili cez seba. Vracia [od, do] v osi strany
           alebo null. */
        const boxNaStrane = (side) => {
          if (!state.box || !state.box.on) return null;
          const bp = boxPrice();
          if (!bp) return null;
          const W = widthMM(), L = lengthMM();
          const bw = Math.min(bp.w, W), bd = Math.min(bp.d, L);
          if (side === 'rear') return [0, bd];
          if (side === 'front') return bw >= W - 1 ? [0, bd] : null;
          if (side === 'left') return [0, bw];
          return null;
        };
        const carFits = (key) => {
          const c = CARS[key];
          return Boolean(c) && clearLengthMM() >= c.length + 240 && widthMM() >= 2300;
        };
        const anyCarFits = () => CAR_ORDER.some(carFits);
        const loadList = () => model().loads || model().gridLoads || null;
        const hasLoads = () => Boolean(loadList());
        const loadKg = () => (hasLoads() ? loadList()[state.load] : 100);
        const postSize = () => (String(state.model).indexOf('240') > -1 ? 150 : 120);
        /* Owner correction, 2026-09-11: corner and intermediate columns use
           the same square section within each assembly. Archived rectangular
           mesh bounds are retained as source data, not rendered post sections. */
        /* Koverta: koľko stĺpov prístrešok má, aký majú prierez, kde stoja
           rady a kde ležia väznice — to všetko vyplýva zo šírky, nie z otázky
           na zákazníka. Pásma sú odmerané zo všetkých exportov Expivi: do
           6,2 m stojí na štyroch stĺpoch v rohoch a nesú ho tri väznice, od
           6,6 m na šiestich (rohy + stredný rad) a väzníc je päť. Soltec
           žiadne pásma nemá a ide ďalej po svojom. */
        const kvBand = () => {
          const g = model().kvGeom;
          if (!Array.isArray(g) || !g.length) return null;
          const w = widthMM();
          let band = g[g.length - 1];
          for (const b of g) if (w <= b.max) { band = b; break; }
          /* So stenou stojí prístrešok ako šesťstĺpová zostava z Expivi:
             krajné rady stĺpov v osiach čelných rámov, teda v rohoch,
             stredný pod prostrednou väznicou a väznice delia rozpätie na
             rovnaké polia. Štvorstĺpová zostava so stĺpmi pod väznicami
             steny v Expivi nemala — otázky na ne boli pri nej skryté. */
          if (band.stlpyNaVaznici && model().kvStenovyPas && kvStenovyRezim()) {
            return Object.assign({}, band, model().kvStenovyPas,
              { stlpyNaVaznici: false, vaznicStred: null, stenovy: true });
          }
          /* Hĺbka 5,2 m, štyri stĺpy (výkres 05000520-04, pokyn majiteľa
             17. 12. 2026): pri vjazde strecha prečnieva o 1 049 mm a predné
             stĺpy stoja pod prvým priečnym profilom (os 1 099 mm od hrany),
             zadné stĺpy stoja v rohoch pri odkvape — zvod ide vzadu vľavo
             po rohovom stĺpe. */
          if (band.stlpyNaVaznici && lengthMM() === 5200) {
            return Object.assign({}, band, { stlpyNaVaznici: false, predPresah: 1099 });
          }
          return band;
        };
        /* Steny prístrešku Koverta (pokyn majiteľa, 24. 9. 2026):
           - so stenou stoja stĺpy v rohoch a na oboch bokoch po tri
             (cena v Expivi bola so šiestimi stĺpmi), stredný presne v strede,
           - zadná stena má stĺp v strede len pri šírke nad 4 m,
           - stenu možno dať len na zadnú, ľavú a pravú stranu — predná je
             vjazd (strany zo zoznamu `wallPriced` modelu). */
        /* Obrys prístrešku na obrazovke (v jednotkách viewBoxu) — dotyk mimo
           neho na mobile posúva stránku, dotyk na ňom otáča model. */
        let modelBox = null;
        const kvSteny = () => ((model().kvGeom && model().roofKit === 'koverta')
          ? ['rear', 'front', 'left', 'right'].filter((s) => state.sides[s] && state.sides[s] !== 'open')
          : []);
        const kvStenovyRezim = () => kvSteny().length > 0;
        const kvPanelVolba = () => model().roofKit === 'koverta' && Boolean(model().kvPanelBySize);
        const kvMaxStien = () => Number(model().maxStien) || 4;
        const kvStrednyNaBoku = () => true;
        const kvStranyStien = () => ((model().kvGeom && model().roofKit === 'koverta' && Array.isArray(model().wallPriced))
          ? model().wallPriced : null);
        /* Strana, ktorou prístrešok priľne k domu (osadenie „Pri stene“,
           „V rohu“…), výplň nedostane: stena, ZIP roleta či panel by stáli
           tesne pred fasádou a v náhľade sa kreslili cez ňu. Strany, ktoré
           pripúšťa model, a strany pri dome sa preto skladajú do jedného
           pravidla. */
        /* Soltec SL má spád priznaný po dĺžke, takže predná a zadná strana
           (merajú dĺžku) majú šikmú hornú hranu. ZIP roleta ani panely sa na
           ne nemontujú — v pôvodnom konfigurátore tie strany ponúkané neboli
           (pokyn majiteľa, 17. 12. 2026). Koverta (kvGeom) steny na všetkých
           stranách rieši vlastnými pravidlami nižšie. */
        const sikmaStrana = (strana) => {
          const m = model();
          if (m.kvGeom) return false;
          const priznany = m.fallShown === true || /priznan/i.test(m.roofNote || '');
          return priznany && (strana === 'front' || strana === 'rear');
        };
        /* Široká Koverta pre 3 autá: steny pri nej nie sú nacenené a majiteľ
           ich rieši individuálne, preto sa pri nej neponúkajú vôbec. */
        const kvTriAuta = () => {
          const t = model().kvTriAuta;
          return t && widthMM() > t.od ? t : null;
        };
        const kvStenaSmie = (strana) => {
          if (kvTriAuta()) return false;
          if (sikmaStrana(strana)) return false;
          const d = kvStranyStien();
          if (d && d.indexOf(strana) < 0) return false;
          return placementWalls().indexOf(strana) < 0;
        };
        const prvaVolnaStrana = () => ['rear', 'front', 'left', 'right'].find((k) => kvStenaSmie(k)) || 'front';
        const kvStlpyVCele = () => {
          const nad = Number(model().stenaStredStlpNad) || 0;
          if (!nad || !kvStenovyRezim() || widthMM() <= nad) return [];
          return ['left', 'right'].filter((s) => state.sides[s] !== 'open');
        };
        /* --- osnova prístreška ------------------------------------------
           Celá konštrukcia stojí na jednej osnove a nie na tabuľke rozmerov.
           Obvodový rám má dve pozdĺžne osi: zadnú 52 mm od zadnej hrany
           strechy a odkvapovú 196 mm od odkvapovej — tam je 159 mm kapsa pre
           žľab. Väznice delia rozpätie medzi tými dvoma osami na rovnaké
           polia a stĺpy stoja pod osami tej istej osnovy: v štvorstĺpovej
           zostave pod oboma osami rámu, v šesťstĺpovej ešte pod prostrednou
           väznicou. Overené na kompletných scénach 14069 (7,0 × 6,0) a 14192
           (7,0 × 5,2): tento vzorec dáva ich odmerané osi väzníc presne na
           milimeter a osi stĺpov do 40 mm. */
        const kvMeasured = () => {
          const sizes = model().kvBySize;
          return sizes && sizes[`${widthMM()}x${lengthMM()}`];
        };
        const kvRoofRef = () => {
          const base = model().kvRef || {};
          const roofSizes = model().kvRoofBySize || {};
          const roof = roofSizes[`${widthMM()}x${lengthMM()}`] || {};
          /* Horné rameno lemovania má 120 mm na všetkých stranách (pokyn
             majiteľa, 16. 12. 2026). Namerané 190/240 mm zo starých scén
             v dátach ostávajú, ale strecha ich už nepoužíva. */
          const LEM_SIRKA = 120;
          return {
            ...base, ...roof,
            lemCelo: LEM_SIRKA,
            lemBok: LEM_SIRKA
          };
        };
        const kvOsnova = () => {
          const measured = kvMeasured();
          if (measured) return {
            zad: measured.frameAxes[0], odk: measured.frameAxes[1],
            stred: measured.postAxes[1], vaz: measured.purlinAxes.slice(),
            pole: null
          };
          const R = model().kvRef || {}, L = lengthMM(), b = kvBand();
          const rw = Number(R.ramW) || 74;
          const zad = (Number(R.ramZad) || 15) + rw / 2;
          const odk = L - (Number(R.ramOdkvap) || 159) - rw / 2;
          /* Počet väzníc nie je pevný: pole medzi nimi má strop a väzníc je
             toľko, aby ho žiadne pole neprekročilo. Strop je odmeraný —
             960 mm pri 7,0 m šírke, 1 440 mm pri užších. Katalógové hĺbky tak
             dajú presne ten počet, ktorý je v exporte (2 na 3,0 m, 3 na
             4,0 m, 5 na 5,2 aj 6,0 m pri siedmich metroch šírky). */
          const stred = (zad + odk) / 2;
          /* Štvorstĺpová a šesťstĺpová varianta majú väznice inde — v exporte
             sú obe sady vedľa seba a líšia sa rozstupom. Štvorstĺpová ich má
             po L/4 + 250 od stredu (na 6,0 m to je 1 750, na 5,6 m 1 650) a
             stoja pod krajnými dvoma stĺpy. Šesťstĺpová delí rozpätie medzi
             osami čelných rámov na rovnaké polia so stropom. */
          if (b && b.vaznicStred) {
            const sm = L / 4 + Number(b.vaznicStred);
            const vazSm = [stred - sm, stred, stred + sm];
            /* Predný presah podľa výkresu: prvý priečny profil (a pod ním
               predné stĺpy) stojí presne tam, kde ho má výkres. */
            if (b.predPresah) vazSm[0] = Number(b.predPresah);
            return { zad: zad, odk: odk, stred: stred, pole: sm, vaz: vazSm };
          }
          const strop = Number(b && b.vaznicPole) || 0;
          const nv = strop > 0
            ? Math.max(1, Math.ceil((odk - zad) / strop) - 1)
            : Math.max(1, Number(b && b.vaznic) || 3);
          const pole = (odk - zad) / (nv + 1);
          const vaz = [];
          for (let i = 1; i <= nv; i++) vaz.push(zad + pole * i);
          return { zad: zad, odk: odk, stred: stred, vaz: vaz, pole: pole };
        };
        /* Osi stĺpov. Stĺp nikdy nestojí sám o sebe — buď pod väznicou, alebo
           v osi čelného rámu.

           Štvorstĺpová varianta stojí pod krajnými dvoma väznicami z troch a
           strecha jej na oboch koncoch prečnieva vyše metra. Šesťstĺpová má
           krajné rady v osiach čelných rámov, teda pri hranách strechy, a
           stredný rad pod prostrednou väznicou. Odmerané zo všetkých exportov
           (prierez podľa podkladu majiteľa 100 × 100 v rohoch aj v strede,
           2026-09-16) — nie je to voľba, vyplýva to zo šírky. */
        const kvOsiStlpov = () => {
          const measured = kvMeasured();
          if (measured) return measured.postAxes.slice();
          const o = kvOsnova(), b = kvBand(), n = Math.max(2, postLayout().n);
          if (b && b.stlpyNaVaznici) return [o.vaz[0], o.vaz[o.vaz.length - 1]];
          if (b && b.predPresah) return [o.vaz[0], o.odk];
          const out = [o.zad];
          for (let i = 1; i < n - 1; i++)
            out.push(o.vaz[Math.round(((o.vaz.length - 1) * i) / (n - 1))]);
          out.push(o.odk);
          return out;
        };
        /* Prierez stĺpa. Presné legacy 7000 × 5200/6000 zostavy ostávajú
           podľa kvBySize/Expivi. Novšie aktívne exporty smú použiť 100 × 100 ×
           2392 iba vtedy, keď ich sourceCatalog je priamo potvrdený v archíve. */
        const kvExportPost100 = () => {
          if (kvMeasured()) return false;
          const roof = (model().kvRoofBySize || {})[`${widthMM()}x${lengthMM()}`] || {};
          const ids = model().post100Catalogs || [];
          return ids.indexOf(Number(roof.sourceCatalog)) > -1;
        };
        const kvStlpRez = (i, n) => {
          const R = model().kvRef || {}, b = kvBand();
          const rohovy = i === 0 || i === n - 1;
          const side = kvExportPost100() ? 100 : (Number(R.postW) || 100);
          // Connection role is independent of section: four-post cantilever
          // assemblies still connect along the side beam, not the end frame.
          const roh = rohovy && !(b && b.stlpyNaVaznici) && !(b && b.predPresah && i === 0);
          return { d: side, w: side, roh };
        };
        /* Krytinu volí len model, ktorý ju v cenníku má — teda G. Ostatné
           modely majú strechu danú (ISO panel, lamely, trapéz), tak im sem
           nič netreba. */
        const roofSkin = () => (model().glazed === true
          ? (ROOF_SKINS[state.roofSkin] || ROOF_SKINS[0]) : null);
        /* Model z druhej rady s rovnakým profilom: F170 ↔ G170, F240 ↔ G240. */
        const parKrytiny = (sklo) => {
          const cislo = (String(state.model).match(/\d{3}/) || [])[0];
          if (!cislo) return null;
          return Object.keys(BIO.models).find((k) => {
            const m = BIO.models[k];
            return m && m.roof === 'panel' && m.roofKit !== 'koverta'
              && (m.glazed === true) === sklo && k.indexOf(cislo) >= 0;
          }) || null;
        };

        const postD = () => {
          const b = kvBand();
          if (b) return kvStlpRez(0, 2).d;
          return Number(model().postD) || postSize();   // pozdĺž hĺbky
        };
        const postW = () => {
          const b = kvBand();
          if (b) return kvStlpRez(0, 2).w;
          return Number(model().postW) || postSize();   // cez šírku
        };
        const postLayout = () => {
          const L = lengthMM();
          const m = model();
          /* Soltec odvodzuje počet stĺpov z dĺžky a zaťaženia. Koverta ho
             predáva ako voľbu — 4-stĺpová a 6-stĺpová varianta majú v cenníku
             vlastnú cenu — takže si ho model povie rovno. */
          const b = kvBand();
          if (b && b.postsPerSide) return { n: Math.max(2, b.postsPerSide), oh: 0 };
          if (m.postsPerSide) return { n: Math.max(2, m.postsPerSide), oh: 0 };
          const four = m.post4 || 6000;
          let n = L <= four ? 2 : 3;
          /* "240 kg/m2: smax = 0,3 m, post distance max. 3 m" - the load picks
             the post count as much as the length does, and nothing here read
             it, so a 6 m SL at 240 stood on its four corners alone. */
          const gap = m.postGap240;
          if (gap && loadKg() >= 240) n = Math.max(n, Math.ceil(L / gap) + 1);
          return { n, oh: 0 };
        };
        const FALLBACK_PLACEMENTS = [
          { id: 'tip1', label: 'Samostatne stojaca', walls: [] },
          { id: 'tip2', label: 'Pri stene, kolmo', walls: ['rear'] },
          { id: 'tip4', label: 'Pri stene, pozdĺž', walls: ['left'] },
          { id: 'tip7', label: 'V rohu', walls: ['rear', 'left'] },
          { id: 'tip0', label: 'Bez stĺpov, medzi stenami', walls: ['rear'], noPosts: true },
          { id: 'tip6', label: 'Voľné stĺpy', walls: [], freePosts: true }
        ];
        const PLACEMENTS = (Array.isArray(BIO.placements) && BIO.placements.length) ? BIO.placements : FALLBACK_PLACEMENTS;
        const placement = (id) => PLACEMENTS.find((pp) => pp.id === (id || state.placement)) || PLACEMENTS[0];
        const placementWalls = () => placement().walls || [];
        if (!PLACEMENTS.some((pp) => pp.id === state.placement)) state.placement = PLACEMENTS[0].id;
        const postCount = () => {
          const lay = postLayout(), pl = placement();
          if (pl.noPosts) return 0;
          if (kvBand()) return kvMiestaStlpov().length;
          const w = pl.walls || [];
          const cant = pl.cantilever;
          let n = 0;
          for (let xi = 0; xi < lay.n; xi++) {
            for (const py of [0, 1]) {
              if (w.indexOf('rear') > -1 && py === 0) continue;
              if (w.indexOf('front') > -1 && py === 1) continue;
              if (w.indexOf('left') > -1 && xi === 0) continue;
              if (w.indexOf('right') > -1 && xi === lay.n - 1) continue;
              /* Prístrešok bez zadných stĺpov: strecha na tom konci prečnieva
                 a nesie ju konzola, nie stĺp. Nestojí pri stene, takže tu
                 nejde o žiadnu stenu — len o chýbajúci rad stĺpov. */
              if (cant === 'left' && xi === 0) continue;
              if (cant === 'right' && xi === lay.n - 1) continue;
              if (pl.freePosts && xi !== 0 && xi !== lay.n - 1) continue;
              n++;
            }
          }
          return n;
        };
        /* left edges, so the end posts finish flush with the ends of the roof */
        const postXs = () => {
          const L = lengthMM(), lay = postLayout(), ps = postD(), span = L - ps;
          /* Odmerané polohy stĺpov z modelu Koverta v Expivi. Kde ich pre danú
             hĺbku a variantu máme, berú sa tak, ako sú — dopočítaná rozteč by
             tam bola vymyslená. Šesťstĺpová varianta má napríklad všetky tri
             rady vtiahnuté dnu a strecha na oboch koncoch prečnieva, čo by z
             rovnomerného delenia nikdy nevyšlo. */
          if (kvBand()) {
            /* Stĺp stojí v osi osnovy a je na ňu vycentrovaný; keď by takto
               prečnieval cez hranu strechy, zarovná sa s ňou. */
            const osi = kvOsiStlpov(), n = osi.length;
            return osi.map((a, i) => {
              const r = kvStlpRez(i, n);
              if (kvMeasured()) return a - r.d / 2;
              return Math.round(Math.min(Math.max(a - r.d / 2, 0), L - r.d));
            });
          }
          const rady = model().postRows && model().postRows[String(L)];
          const merane = rady && rady[String(lay.n)];
          if (merane) return merane.map((v) => Math.round(Math.min(Math.max(v, 0), span)));
          if (lay.n <= 2) return [0, span];
          /* Both "+ lopa" drawings stand the middle pair at the box's inner
             wall - P5 and P6 are the box's inner corners - so the store closes
             against a post instead of one landing in the middle of a clad face. */
          const bp = state.box && state.box.on ? boxPrice() : null;
          if (bp) {
            const at = Math.min(bp.d, L) - ps;
            if (at > ps && at < span - ps) return [0, Math.round(at), span];
          }
          if (lay.n === 3) {
            /* The books draw the middle pair at a distance, not at a fraction:
               "Mozna pozicija stebra P5 - Dolzina P1-P5 = 2306 mm" on a 17
               profile, 3416 on a 24, whatever the overall length. A third of
               the span drifted with it - 2 959 mm on an 8,7 m carport - so the
               bay a car parks in grew with the roof. A pergola's book gives no
               position, so that one still stands at mid-span. */
            /* Nerovnaké polia nie sú chyba, je to parkovanie: do kratšieho
               poľa sa zaparkuje jedno auto, do dlhšieho dve — auto stojí
               dĺžkou naprieč šírkou prístrešku, takže polia delia frontu.
               Preto P5 drží pevný odstup bez ohľadu na dĺžku strechy a
               nesmie sa „opraviť" na rovnomerné delenie. */
            /* Prestrešenie terasy nemá parkovacie polia — stredný stĺp
               stojí v strede dĺžky, nie v odstupe P5 z výkresu carportu. */
            if (BIO.page === 'canopy') return [0, Math.round(span / 2), span];
            const p5 = model().p5;
            if (p5) return [0, Math.round(Math.min(p5, span / 2)), span];
            const t = model().roof === 'panel' ? 0.34 : 0.5;   // access bay, or mid-span
            return [0, Math.round(span * t), span];
          }
          /* Four or more a side is the load's doing, not the length's, and the
             rule that put them there is a spacing - so they go up evenly and
             every bay comes out under it. */
          const out = [];
          for (let i = 0; i < lay.n; i++) out.push(Math.round((span * i) / (lay.n - 1)));
          return out;
        };
        /* Kde naozaj stojí každý stĺp Koverty. Rad `postXs()` je poloha po
           hĺbke; na bočnej strane bez steny stredný stĺp chýba a zadná či
           predná stena nad 4 m pridá stĺp do stredu čela. Kreslenie, počet
           stĺpov, LED aj test čítajú tento jeden zoznam. */
        /* Os stredného radu pri Koverte pre 3 autá. Na realizácii delí šírku
           na 3 m a 6 m — 3 m od ľavého boku pri pohľade od vjazdu (pokyn
           majiteľa). Bez údaja v dátach ostáva v strede. */
        const kvStredRadY = (W) => {
          const t = model().kvTriAuta;
          const od = t && Number(t.stredOd);
          if (!od || od <= 0 || od >= W) return W / 2;
          return t.stredZ === 'py0' ? od : W - od;
        };
        const kvMiestaStlpov = () => {
          const xs = postXs(), n = xs.length, W = widthMM();
          const vsun = kvMeasured() ? kvMeasured().postInset : Number(model().postInset) || 0;
          const out = [];
          xs.forEach((px, xi) => {
            const rz = kvStlpRez(xi, n);
            [0, 1].forEach((strana) => {
              if (xi > 0 && xi < n - 1 && !kvStrednyNaBoku(strana === 0 ? 'rear' : 'front')) return;
              out.push({ px, py: strana === 0 ? vsun : W - rz.w - vsun, xi, rz, celo: false, strana });
            });
            /* Koverta pre 3 autá: tretí rad stĺpov v strede šírky pod
               pozdĺžnym nosníkom, ako na realizácii Klokočov (3 × 3 stĺpy). */
            const b = kvBand();
            if (b && b.stredRad) {
              out.push({ px, py: Math.round(kvStredRadY(W) - rz.w / 2), xi, rz: Object.assign({}, rz, { roh: false }), celo: false, strana: 2 });
            }
          });
          kvStlpyVCele().forEach((s) => {
            const xi = s === 'left' ? 0 : n - 1;
            const rz = Object.assign({}, kvStlpRez(xi, n), { roh: false });
            out.push({ px: xs[xi], py: Math.round(W / 2 - rz.w / 2), xi, rz, celo: true, strana: s });
          });
          return out;
        };
        const sideSpan = (side) => {
          const cela = side === 'front' || side === 'rear' ? lengthMM() : widthMM();
          const box = boxNaStrane(side);
          return box ? Math.max(0, cela - (box[1] - box[0])) : cela;
        };

        /* KOVER​TA side-wall anchors must follow the real faces of the current
           post sections, not the generic Soltec 120 mm post placeholder.
           This function is intentionally Koverta-only and does not change
           post axes or post sections; it derives the infill run from the same
           postXs()/kvStlpRez() geometry that draws the steel posts. */
        const kvWallAnchor = (side) => {
          if (!model().kvGeom) return null;
          const xs = postXs();
          if (!xs.length) return null;
          const n = xs.length;
          const W = widthMM();
          const vsun = kvMeasured() ? kvMeasured().postInset : Number(model().postInset) || 0;
          const rez = (i) => kvStlpRez(i, n);
          const sectionScale = (indices) => Math.min(...indices.map((i) => {
            const r = rez(i);
            return Math.min(r.d, r.w);
          }));
          if (side === 'rear' || side === 'front') {
            const first = rez(0), last = rez(n - 1);
            const vFace = side === 'rear' ? vsun : W - vsun;
            const cuts = [];
            for (let i = 1; i < n - 1; i++) {
              const r = rez(i);
              cuts.push([xs[i], xs[i] + r.d]);
            }
            return {
              axis: 'x',
              out: side === 'rear' ? -1 : 1,
              vFace,
              runFrom: xs[0] + first.d,
              runTo: xs[n - 1],
              cuts,
              guideScale: sectionScale(xs.map((_, i) => i))
            };
          }
          const xi = side === 'left' ? 0 : n - 1;
          const r = rez(xi);
          /* Lamelová stena na kratšej (zadnej) strane stojí medzi stĺpmi
             rovnako ako na dlhých stranách – rozhodnutie majiteľa zo 16. 11.
             2026. Predtým (pripomienka zo 6. 10.) bežala pred stĺpmi cez celú
             šírku a lamely prekrývali rohové stĺpy. */
          const vFace = side === 'left' ? xs[xi] : xs[xi] + r.d;
          return {
            axis: 'y',
            out: side === 'left' ? -1 : 1,
            vFace,
            runFrom: vsun + r.w,
            runTo: W - vsun - r.w,
            cuts: [],
            guideScale: Math.min(r.d, r.w)
          };
        };
        /* How many leaves a side is made of. The price worked this out and the
           drawing assumed two, so a five-leaf H50 was quoted and drawn as a
           pair. One answer, so what a customer sees is what is on the quote.
           G2 folds rather than slides and the book caps a folding leaf at
           650 mm, which is what sets its count. */
        const G2_LEAF_MAX = 650;
        const sideLeaves = (kind, span) => {
          if (kind === 'h50l' || kind === 'h50a') {
            const ws = BIO.slideW || [];
            const widest = ws[ws.length - 1] || 1200;
            return Math.max(2, Math.ceil(span / widest));
          }
          if (kind === 'g1') {
            const g = BIO.glassPanel;
            if (g) {
              const sys = ['2', '3', '4', '5'].find((k) => g[k] && span <= g[k].len[g[k].len.length - 1] && span >= g[k].len[0]);
              if (sys) return Number(sys);
            }
            return 2;
          }
          if (kind === 'g2') return Math.max(2, Math.ceil(span / G2_LEAF_MAX));
          return 0;
        };

        /* The roof is a run of ISO panels, not a run of secondary-beam bays: the
           two spacings are different things and only the panels show as seams.
           The module falls out of the model's own length list, because the
           standard lengths on the "Konfiguracije strehe" pages step by exactly
           one panel - 1080 mm on a 170 profile, 1110 on a 240, over an end
           allowance of 63 resp. 93 mm. A length that is not on the list is made
           up with cut panels, two of equal width, one at each end, so the roof
           reads symmetrical. Systems whose lengths run
           free rather than by the module - SL and the glazed G - have no such
           table and keep the plain division. */
        const PANEL_MIN = 900, PANEL_MAX = 1300;
        const roofModule = () => {
          const m = model();
          if (m.glazed === true || m.roof !== 'panel') return null;
          const ls = m.lengths || [];
          if (ls.length < 3) return null;
          const counts = {};
          for (let i = 1; i < ls.length; i++) {
            const d = ls[i] - ls[i - 1];
            counts[d] = (counts[d] || 0) + 1;
          }
          let p = 0, best = 0;
          for (const k in counts) if (counts[k] > best) { best = counts[k]; p = Number(k); }
          if (best < 2 || p < PANEL_MIN || p > PANEL_MAX) return null;
          // the allowance comes off a length that is itself on the module
          const std = ls.find((L) => ls.indexOf(L + p) > -1);
          if (std == null) return null;
          return { p: p, e: ((std % p) + p) % p };
        };
        /* left-to-right panel widths across the length, cut panels included */
        const roofPanels = () => {
          const mod = roofModule();
          if (!mod) return null;
          const L = lengthMM();
          const usable = L - mod.e;
          let full = Math.floor(usable / mod.p);
          let rem = usable - full * mod.p;
          if (full < 1) return null;
          /* Zvyšok pod touto hranicou nie je panel, ale škára. Priečny profil
             stojí na každom rozhraní modulov a je 50 až 80 mm široký, takže do
             modulu užšieho než dva profily sa paluba nezmestí: susedné profily
             sa prekryli a medzi nimi ostala diera bez panela — presne to bolo
             vidieť pri pravom kraji strechy. Taký zvyšok sa preto rozpustí do
             všetkých plných modulov a švy ostanú rovnomerné. */
          /* Zvyšok do pár centimetrov je zaokrúhlenie, nie panel. */
          if (rem < 50) return new Array(full).fill(mod.p + rem / full);
          /* Strecha je súmerná: plné panely v strede a dva rovnako skrátené na
             krajoch. Keď sa tri plné nezmestia, montuje sa jeden celý a dva
             skrátené na šírku, nie dva celé a úzky pás pri kraji (pokyn
             majiteľa, 16. 12. 2026). Krajný panel je tak vždy aspoň pol modulu
             a priečne profily neležia tesne vedľa seba. */
          const edge = (mod.p + rem) / 2;
          return [edge].concat(new Array(full - 1).fill(mod.p)).concat([edge]);
        };

        /* --------------------------------------------------------- addons */
        const boxTable = () => {
          const box = BIO.addons && BIO.addons.box;
          if (!box) return null;
          const family = box.modelFamily[state.model];
          return family ? box.tables[family] : null;
        };
        /* Every size the price list carries, each carrying whether it still fits
           the structure as it is set right now. The box stands under the roof at
           one end, so its width cannot pass the width and its depth cannot pass
           the length. Sizes out of reach are kept on screen and disabled with the
           reason; dropping them left the customer with a single dead chip, or
           with the whole box gone and nothing saying why. */
        const boxWidths = () => {
          const t = boxTable();
          if (!t) return [];
          const W = widthMM();
          return t.widths.map((v) => ({ v: v, ok: !t.constrainWidth || v <= W }));
        };
        /* The store is the end bay, and the list gives that bay its own limit:
           "Dolžina lope* (P1-P5) od 1676 mm do 4276 mm" on F170, 1930 to 4526 on
           F240 - shorter than the structure it stands in. The panel table's own
           4 600 is a panel maximum, not a bay, so it sits outside both. */
        const boxBayMax = () => {
          const box = BIO.addons && BIO.addons.box;
          const cap = box && box.bayDepth && box.bayDepth[state.model];
          return cap || Infinity;
        };
        const boxDepths = () => {
          const t = boxTable();
          if (!t) return [];
          const L = lengthMM(), cap = boxBayMax();
          return t.depths.map((v) => ({ v: v, ok: v <= L && v <= cap, overBay: v > cap }));
        };
        /* what is selected if it still fits, otherwise the largest one that does */
        const boxFitIdx = (opts, want) => {
          if (opts[want] && opts[want].ok) return want;
          let best = -1;
          for (let k = 0; k < opts.length; k++) if (opts[k].ok) best = k;
          return best;
        };
        const boxPrice = () => {
          const t = boxTable();
          if (!t) return null;
          const ws = boxWidths(), ds = boxDepths();
          const wi = boxFitIdx(ws, state.box.w), di = boxFitIdx(ds, state.box.d);
          if (wi < 0 || di < 0) return null;
          const w = ws[wi].v, d = ds[di].v;
          const table = t.prices[state.box.fin];
          const row = table && table[String(d)];
          const v = row && row[String(w)];
          return typeof v === "number" ? { v: v, w: w, d: d, wi: wi, di: di } : null;
        };

        /* „Od“ je najlacnejší box, ktorý sa do prístrešku zmestí — nie cena
           práve zvolenej veľkosti a výplne (tá stojí v súhrne). */
        const boxOdCena = (ws, ds) => {
          const t = boxTable();
          if (!t || !t.prices) return null;
          let min = Infinity;
          Object.keys(t.prices).forEach((fin) => ws.forEach((w) => ds.forEach((d) => {
            const v = w.ok && d.ok && t.prices[fin][String(d.v)] && t.prices[fin][String(d.v)][String(w.v)];
            if (typeof v === 'number' && v < min) min = v;
          })));
          return min < Infinity ? min : null;
        };
        const boxFinishLabel = (key = state.box.fin) => ({
          iso: 'ISO panel', wood: 'Drevený obklad', l44es: 'Ťahokov L44-ES', l44alu: 'Lamely L44-ALU20/20'
        }[key] || 'Výplň boxu');
        const boxFinishOptions = () => {
          const t = boxTable();
          const has = (t && t.prices) || {};
          return ['iso', 'wood', 'l44es', 'l44alu']
            .filter((k) => has[k])
            .map((k) => ({ key: k, label: boxFinishLabel(k) }));
        };

        /* Decorative soffit, priced by the square metre off the same list. The
           carport page keeps this control in its own price calculator, so the
           configurator does not repeat it there. */
        const ceilingOptions = () => {
          if (BIO.page === 'carport') return [];
          const c = (BIO.addons && BIO.addons.ceiling) || {};
          return [{ key: 'alu', label: 'ALU lamely' }, { key: 'wood', label: 'Drevené lamely' }]
            .filter((o) => c[o.key] != null);
        };
        const ceilingArea = () => (widthMM() * lengthMM()) / 1e6;
        const ceilingPrice = () => {
          const c = (BIO.addons && BIO.addons.ceiling) || {};
          const rate = c[state.ceiling];
          return rate ? Math.round(rate * ceilingArea()) : null;
        };

        /* ------------------------------------------------------------ price */
        /* Cenník 2026, str. 75: ZIP K130 podľa dĺžky a výšky. Hlavná tabuľka
           pri modeli končí na 6 115 mm a výšku nepozná; zvyšok, kam roleta
           ešte siaha (dĺžka do 6 500 mm, výška do 3 000 mm), sa berie odtiaľto. */
        const ZIP_K130_H = [1000, 1500, 2000, 2500, 3000];
        const ZIP_K130 = [
          [819, 769, 895, 1023, 1150, 1279], [1002, 790, 922, 1053, 1185, 1316], [1184, 819, 956, 1090, 1226, 1363],
          [1367, 845, 986, 1125, 1267, 1406], [1549, 873, 1017, 1163, 1309, 1453], [1732, 903, 1052, 1200, 1352, 1501],
          [1915, 928, 1083, 1236, 1390, 1545], [2097, 945, 1102, 1258, 1416, 1572], [2280, 957, 1115, 1274, 1434, 1592],
          [2462, 985, 1148, 1310, 1476, 1637], [2645, 1011, 1179, 1347, 1515, 1684], [2828, 1039, 1212, 1386, 1556, 1729],
          [3010, 1066, 1244, 1422, 1598, 1775], [3193, 1092, 1276, 1458, 1638, 1819], [3375, 1122, 1309, 1495, 1682, 1867],
          [3558, 1150, 1341, 1533, 1723, 1914], [3741, 1177, 1371, 1567, 1761, 1956], [3923, 1204, 1404, 1604, 1802, 2004],
          [4106, 1224, 1426, 1631, 1833, 2036], [4288, 1235, 1442, 1647, 1853, 2058], [4471, 1262, 1473, 1684, 1892, 2104],
          [4654, 1292, 1508, 1722, 1935, 2152], [4836, 1320, 1540, 1759, 1978, 2197], [5019, 1347, 1572, 1796, 2021, 2243],
          [5201, 1373, 1601, 1830, 2058, 2286], [5384, 1395, 1627, 1860, 2091, 2323], [5567, 1422, 1657, 1892, 2130, 2365],
          [5749, 1664, 1904, 2144, 2385, 2626], [5931, 1689, 1934, 2178, 2423, 2667], [6113, 1715, 1963, 2212, 2460, 2709],
          [6295, 1739, 1992, 2246, 2497, 2750], [6477, 1764, 2022, 2279, 2534, 2791], [6500, 1790, 2052, 2313, 2571, 2833]
        ];
        const ZIP_MAX_L = 6500, ZIP_MAX_H = 3000;
        /* Tabuľka ZIP daného modelu (cenník 2026 pri každom modeli, „pergola
           s výškou do 3 m“). SL 240/60 má zvlášť tabuľku pre strany cez šírku. */
        const zipTable = (side) => {
          const m = model();
          if ((side === 'left' || side === 'right') && Array.isArray(m.zipW)) return m.zipW;
          return Array.isArray(m.zip) ? m.zip : (BIO.zip || []);
        };
        const zipMaxL = (side) => {
          const t = zipTable(side);
          return Math.max(ZIP_MAX_L, t.length ? t[t.length - 1][0] : 0);
        };
        const zipPrice = (span, side) => {
          if (span > zipMaxL(side) + 0.5 || state.height > ZIP_MAX_H) return null;
          /* Šírka rolety v cenníku je najväčšia pre daný riadok. */
          for (const row of zipTable(side)) { if (span <= row[0] + 0.5) return row[1]; }
          const hi = ZIP_K130_H.findIndex((h) => state.height <= h);
          for (const row of ZIP_K130) { if (span <= row[0] + 0.5) return row[1 + hi]; }
          return null;
        };
        /* Brise-soleil E300: cenník 2026, str. 90 — cena za m², výška lamiel
           do 2 800 mm. */
        const e300Price = (span) => {
          const rate = BIO.walls && BIO.walls.e300;
          if (!rate || state.height > 2800) return null;
          return Math.round(rate * (span / 1000) * (state.height / 1000));
        };
        /* Soltec sa vyrába na milimeter, takže jeho posuvník ide plynulo a
           cena skáče po pásmach. Koverta má hotové veľkosti z cenníka a nič
           medzi nimi — posuvník preto na najbližšiu z nich zapadne a cena je
           vždy tá skutočná, nikdy dopočítaná. */
        const snapTo = (values, v) => {
          if (!Array.isArray(values) || !values.length) return v;
          let best = values[0];
          for (const x of values) if (Math.abs(x - v) < Math.abs(best - v)) best = x;
          return best;
        };
        const clampIdx = () => {
          const m = model();
          const snap = m.snap === true;
          if (m.widths && m.widths.length) {
            const oldIndex = Math.max(0, Math.min(Number(state.width) || 0, m.widths.length - 1));
            const rawWidth = Number.isFinite(state.widthValue) ? state.widthValue : m.widths[oldIndex];
            state.widthValue = Math.round(Math.max(m.widths[0], Math.min(rawWidth, m.widths[m.widths.length - 1])));
            if (snap) state.widthValue = snapTo(m.widths, state.widthValue);
            state.width = dimensionBandIndex(m.widths, state.widthValue);
          } else {
            state.width = 0;
            state.widthValue = m.width;
          }
          const oldLengthIndex = Math.max(0, Math.min(Number(state.length) || 0, m.lengths.length - 1));
          const rawLength = Number.isFinite(state.lengthValue) ? state.lengthValue : m.lengths[oldLengthIndex];
          state.lengthValue = Math.round(Math.max(m.lengths[0], Math.min(rawLength, m.lengths[m.lengths.length - 1])));
          if (snap) state.lengthValue = snapTo(m.lengths, state.lengthValue);
          state.length = dimensionBandIndex(m.lengths, state.lengthValue);
          /* Cenník nemusí byť obdĺžnik. F170 má najdlhšie dĺžky publikované
             len pre užšie šírky, takže pri tých dĺžkach sa šírka zastaví tam,
             kde cenník končí — inak by sa siahlo do prázdnej bunky. */
          const cap = Array.isArray(m.maxWidthAt) ? m.maxWidthAt[state.length] : null;
          if (cap && m.widths && m.widths.length && state.widthValue > cap) {
            state.widthValue = snap ? snapTo(m.widths, cap) : cap;
            state.width = dimensionBandIndex(m.widths, state.widthValue);
          }
          /* Koverta pre 3 autá je len v hĺbke 6 m — šírka vyhráva a hĺbka
             sa k nej pridá (pokyn majiteľa: zamknúť na 6 m). */
          const tri = m.kvTriAuta;
          if (tri && state.widthValue > tri.od) {
            if (state.lengthValue !== tri.l) {
              state.lengthValue = tri.l;
              state.length = dimensionBandIndex(m.lengths, state.lengthValue);
            }
            /* Steny sa pri nej neponúkajú, takže zvolené pri užšom rozmere
               nesmú ostať v náhľade ani v cene. */
            ['front', 'rear', 'left', 'right'].forEach((k) => {
              if (state.sides[k] !== 'open') { state.sides[k] = 'open'; if (state.sideOpen) state.sideOpen[k] = 0; }
            });
          }
          const ll = m.loads || m.gridLoads;
          state.load = ll ? Math.max(0, Math.min(state.load, ll.length - 1)) : 0;
        };

        /* Výplň na strane, ktorú celú zakryje zadný box, sa sama zruší: box
           má vlastnú stenu a do ceny ani dopytu výplň nepatrí. */
        const zrusVyplnPodBoxom = () => {
          let zrusene = false;
          ['front', 'rear', 'left', 'right'].forEach((side) => {
            if (state.sides[side] === 'open' || !boxNaStrane(side) || sideSpan(side) >= 200) return;
            state.sides[side] = 'open';
            state.sideOpen[side] = 0;
            zrusene = true;
          });
          return zrusene;
        };
        const priceLines = () => {
          clampIdx();
          zrusVyplnPodBoxom();
          const m = model();
          const lines = [];
          const base = isLoad()
            ? m.prices[String(m.loads[state.load])][state.length]
            : (m.gridLoads
                ? m.prices[String(m.gridLoads[state.load])][state.length][state.width]
                : m.prices[state.length][state.width]);
          /* Sendvičová strecha záhradného prístrešku Koverta má v Expivi
             vlastnú cenu celej zostavy; kde ju Expivi nemal, ide na nacenenie. */
          const panelom = kvPanelVolba() && state.kvStrecha === 'panel';
          const zaklad = panelom ? (m.kvPanelBySize || {})[`${widthMM()}x${lengthMM()}`] : base;
          /* Bunka, ktorú cenník nepublikuje, sa neúčtuje ako nula — ide do
             súhrnu ako položka na nacenenie. */
          const baseOk = Number.isFinite(zaklad) && !jeNaMieru();
          lines.push({ k: `${m.label} · ${money.format(widthMM())} × ${money.format(lengthMM())} mm` + (jeNaMieru() ? ' · rozmer na mieru' : '') + (hasLoads() ? ` · ${loadKg()} kg/m²` : '') + (panelom ? ' · sendvičová strecha' : ''), v: baseOk ? zaklad : null, sum: baseOk ? zaklad : 0, naMieru: jeNaMieru() });
          let open = !baseOk;
          /* Sklo ani zelenú strechu radu G cenník neoceňuje („cena sa určuje
             individuálne pre každý projekt“). Súhrn to musí povedať, inak sa
             cena konštrukcie číta ako cena s krytinou. */
          if (roofSkin()) {
            open = true;
            lines.push({ k: `Krytina strechy: ${roofSkin().label.toLowerCase()}`, v: null, sum: 0 });
          }
          /* Cenník Soltec: „Štyri stĺpy so zvoleným kotvením sú v cene, každý
             ďalší stĺp sa účtuje podľa cenníka.“ Dlhšie zostavy a vyššia
             záťaž stoja na šiestich a viac stĺpoch — tie navyše sa pripočítajú. */
          if (!kvBand() && Number(m.postExtra) > 0) {
            const navyse = Math.max(0, postCount() - 4);
            if (navyse > 0) lines.push({ k: `Ďalšie stĺpy (4 sú v cene): ${navyse} ks`, v: navyse * m.postExtra, sum: navyse * m.postExtra });
          }
          /* Steny išli v Expivi len so šesťstĺpovou konštrukciou, ktorá je
             pri každom užšom rozmere o 600 € drahšia než štvorstĺpová. Tá
             istá suma sa pripočíta, keď si zákazník stenu vyberie. */
          const kvB = kvBand();
          if (kvB && kvB.stenovy) {
            const pr = (m.stenyPriplatokBySize || {})[`${widthMM()}x${lengthMM()}`];
            const prOk = Number.isFinite(pr);
            lines.push({ k: 'Konštrukcia pre steny: 6 stĺpov', v: prOk ? pr : null, sum: prOk ? pr : 0 });
            if (!prOk) open = true;
          }
          for (const side of ['front', 'rear', 'left', 'right']) {
            const kind = state.sides[side];
            if (kind === 'open') continue;
            const opt = SIDE_OPTS.find((o) => o.id === kind);
            const span = sideSpan(side);
            if (span < 200) continue;   // celú stranu zaberá box
            const WALL_CODE = { fi30: 'iso', fw25: 'wood' };

            /* Zverejnené hodnoty sú horné hranice pásiem (výška „do“). */
            const bandKey = (obj, want) => {
              const keys = Object.keys(obj).map(Number).sort((a, b) => a - b);
              return keys[dimensionBandIndex(keys, want)];
            };
            const slidePrice = (mat) => {
              const t = BIO.slide && BIO.slide[mat];
              if (!t || !BIO.slideW) return null;
              const leaves = sideLeaves(kind, span);
              const each = span / leaves;
              if (each < BIO.slideW[0] * 0.75) return null;   // narrower than the book goes
              const band = t[bandKey(t, state.height)];
              const wi = dimensionBandIndex(BIO.slideW, each);
              return { v: band[wi] * leaves, n: leaves };
            };
            const glassPrice = () => {
              const g = BIO.glassPanel;
              if (!g) return null;
              /* Strana kratšia než najmenší rozmer v cenníku sa ocení ako
                 ten najmenší — rovnako ako všade inde najbližšia väčšia. */
              /* Cenník 2026, str. 86–87: najprv štandardné systémy 2, 3 a 4
                 líšt, nad 6 m systémy s plnými lištami (až do 12 m). */
              const sys = span < g['2'].len[0] ? '2'
                : ['2', '3', '4', '2p', '3p', '4p'].find((k) => g[k] && span <= g[k].len[g[k].len.length - 1] && span >= g[k].len[0]);
              if (!sys) return null;
              const t = g[sys], band = t.h[bandKey(t.h, state.height)];
              const li = dimensionBandIndex(t.len, span);
              return { v: band[li], n: parseInt(sys, 10), plne: sys.endsWith('p') };
            };
            /* Steny Koverta stoja v cenníku ako celá strana podľa rozpätia,
               nie sadzbou za meter. Tabuľka visí na modeli, lebo záhradný
               prístrešok má za to isté rozpätie iné číslo než prístrešok pre
               auto. Medzi dvoma zverejnenými rozpätiami sa nič nedopočítava —
               platí to nižšie, presne ako pri Soltec pásmach. */
            const kvMat = (BIO.sideMat || {})[kind];
            const kvWall = () => {
              /* Cenu majú len steny, ktoré mal cenník Expivi: ľavá, pravá
                 a zadná. Prednú stenu Expivi nepoznal — tá ide na nacenenie. */
              if (Array.isArray(m.wallPriced) && m.wallPriced.indexOf(side) < 0) return null;
              const exactSide = m.wallSideBySize && m.wallSideBySize[`${widthMM()}x${lengthMM()}`];
              if ((side === 'front' || side === 'rear') && exactSide) {
                return Number.isFinite(exactSide[kvMat]) ? exactSide[kvMat] : null;
              }
              const exactBack = m.wallBackBySize && m.wallBackBySize[`${widthMM()}x${lengthMM()}`];
              if ((side === 'left' || side === 'right') && exactBack) {
                return Number.isFinite(exactBack[kvMat]) ? exactBack[kvMat] : null;
              }
              const t = (side === 'front' || side === 'rear') ? m.wallSide : m.wallBack;
              if (!t) return null;
              const bands = Object.keys(t).map(Number).sort((a, b) => a - b);
              if (!bands.length) return null;
              const row = t[String(bands[dimensionBandIndex(bands, span)])];
              const v = row && row[kvMat];
              return typeof v === 'number' ? v : null;
            };

            let value = null, note = '';
            if (kvMat) value = kvWall();
            else if (kind === 'zip') {
              /* Roleta K130 je najviac 6 500 mm dlhá. Dlhšia strana sa
                 rozdelí na rovnaké polia a každé sa ocení z cenníka. */
              const polia = Math.max(1, Math.ceil(span / zipMaxL(side)));
              const jedno = zipPrice(span / polia, side);
              value = jedno === null ? null : jedno * polia;
              if (polia > 1) note = `${polia} ${polia < 5 ? 'polia' : 'polí'} po ${mm(Math.round(span / polia))}`;
            }
            else if (kind === 'e300') value = e300Price(span);
            else if (WALL_CODE[kind]) {
              /* Cenník 2026, str. 83: pevné steny FW25 a FI30 sa účtujú za m². */
              const rate = BIO.walls && BIO.walls[kind];
              value = rate ? Math.round(rate * (span / 1000) * (state.height / 1000)) : null;
            } else if (kind === 'h50l' || kind === 'h50a') {
              const r = slidePrice(kind === 'h50l' ? 'wood' : 'alu');
              if (r) { value = r.v; note = `${r.n} ${r.n === 1 ? 'krídlo' : r.n < 5 ? 'krídla' : 'krídel'}, 2 vodiace lišty`; }
            } else if (kind === 'g1' || kind === 'g2') {
              /* Sklenené panely zatiaľ nemontujeme: v súhrne bez ceny a bez
                 „na nacenenie“, aby to nevyzeralo ako ponuka. */
              lines.push({ k: `${SIDE_LABEL[side]}: ${opt.label}`, v: null, sum: 0, coskoro: true });
              continue;
            }
            if (value === null) open = true;
            lines.push({ k: `${SIDE_LABEL[side]}: ${opt.label}${note ? ' · ' + note : ''}`, v: value, sum: value || 0 });
          }
          const bp = state.box.on ? boxPrice() : null;
          if (bp) {
            lines.push({
              k: `Zadný box ${mm(bp.w)} × ${mm(bp.d)} · ${boxFinishLabel()}`,
              v: bp.v, sum: bp.v
            });
          }
          if (state.ceiling !== 'none' && ceilingOptions().length) {
            const cv = ceilingPrice();
            lines.push({
              k: `Dekoratívny strop: ${state.ceiling === 'wood' ? 'drevené lamely' : 'ALU lamely'} · ${area1.format(ceilingArea())} m²`,
              v: cv, sum: cv || 0
            });
            if (cv === null) open = true;
          }
          if (state.ledSet.on && BIO.addons && BIO.addons.led) {
            const qty = Math.max(1, state.ledSet.qty || 1);
            const lens = ['500', '1000', '1500'];
            const set = BIO.addons.led[state.ledSet.type];
            const v = set ? set[lens[state.ledSet.len]] : null;
            const label = { warm: 'teplá biela', neutral: 'neutrálna', rgb: 'RGB' }[state.ledSet.type];
            lines.push({
              k: `LED ${mm(Number(lens[state.ledSet.len]))} · ${label} × ${qty}`,
              v: v ? v * qty : null, sum: v ? v * qty : 0
            });
            if (!v) open = true;
          }
          const priceExtra = (it) => {
            const q = state.extras[it.id] || 0;
            if (!q) return;
            const v = it.price == null ? null : it.price * q;
            if (v === null) open = true;
            lines.push({ k: it.label + (q > 1 ? ' × ' + q : ''), v: v, sum: v || 0 });
          };
          (BIO.extras || []).forEach((g) => g.items.forEach(priceExtra));
          (BIO.roofOpt || []).forEach(priceExtra);
          if (BIO.addons && BIO.addons.sensors) {
            const names = { wind: 'Snímač vetra', rain: 'Snímač dažďa', temp: 'Snímač teploty', snow: 'Snímač snehu', presence: 'Snímač prítomnosti' };
            Object.keys(names).forEach((k) => {
              if (!state.sensors[k]) return;
              const v = BIO.addons.sensors[k];
              lines.push({ k: names[k], v: v || null, sum: v || 0 });
              if (!v) open = true;
            });
          }
          if (state.anchor !== 'none') {
            const each = BIO.anchors ? BIO.anchors[state.anchor] : null;
            const total = each ? each * postCount() : null;
            if (total === null) open = true;
            lines.push({ k: `Vonkajšie kotvenie × ${postCount()}`, v: total, sum: total || 0 });
          }
          /* Voľby, ktoré prístrešok naozaj ponúka — kotvenie, odkvap. Tie s
             cenou vstupujú do súčtu, tie bez nej idú do súhrnu ako položka na
             nacenenie, aby si zákazník nemyslel, že sú zadarmo. */
          PICKS.forEach((g) => {
            const o = g.opts.find((x) => x.id === state.picks[g.id]) || g.opts[0];
            if (!o || o.tichy) return;
            const v = Number.isFinite(o.cena) ? o.cena : null;
            if (v === null) open = true;
            lines.push({ k: `${g.title}: ${o.t}`, v, sum: v || 0 });
          });
          /* Odkvap so zvodom je pri prístreškoch Koverta súčasťou zostavy a
             nie voľbou, takže sa už neponúka ako prepínač. V cene je, tak to
             tak aj stojí v súhrne. Predtým tu bolo „na nacenenie", čo si
             zákazník čítal ako príplatok — a stránka pritom na tom istom
             dychu sľubovala odkvap v základnej cene. */
          if (maOdkvap() && model().roofKit === 'koverta') {
            lines.push({ k: 'Odkvap a zvod', v: null, sum: 0, vCene: true });
          }
          [[state.frameColor, 'frame', 'konštrukcie'], [state.louverColor, 'louver', 'lamiel']].forEach(([c, kam, co]) => {
            if (c.std) return;
            const v = (BIO.surcharge && BIO.surcharge[kam]) || null;
            if (v === null) open = true;
            lines.push({ k: `Príplatok za farbu ${co} ${c.ral}`, v, sum: v || 0 });
          });
          return { lines, total: lines.reduce((a, l) => a + l.sum, 0), open };
        };

        /* --------------------------------------------------------- stage svg */
        const canvas = cfgRoot.querySelector('[data-sp-canvas]');
        /* Test-only snapshot of geometry already used by the Koverta renderer.
           It is reset for every stage render, so tests can prove physical
           contacts without reconstructing dimensions from SVG pixels. */
        let lastKvAccessoryGeometry = null;

        /* ---------------------------------------------------------------- camera
           A yaw/pitch camera with an orthographic projection. Every part is built
           as 3D quads, then painted far-to-near, so the model stays correct from
           any angle - including from underneath, where the roof soffit shows. */
        /* Otváracia výška oka nie je jedna pre všetko. Plná strecha vyzerá
           lepšie z výšky očí — stĺpy zostanú vysoké a stavba vyzerá ako stavba,
           nie ako stolík. Lamelová strecha z tej istej výšky splynie do jednej
           čiernej plochy, lebo lamely sa prekryjú, takže tá potrebuje vyššie oko. */
        const FRONT_EL = () => (model().roof === 'panel' ? 0.26 : 0.42);
        let viewTouched = false;
        let lastRoofKind = null;
        const view = { az: -0.62, el: 0.42 };
        let manualZoom = 1;
        const zoomPan = { x:0, y:0 };
        let cameraRun = 0;
        /* Zruší aj dobiehanie otáčania (orbitKrok nižšie), aby tlačidlo
           pohľadu či šípky neťahal späť nedobehnutý ťah. */
        let orbitZrus = () => {};
        const stopCamera = () => { if (cameraRun) cancelAnimationFrame(cameraRun); cameraRun = 0; orbitZrus(); };
        const animateCamera = (az, el) => {
          stopCamera();
          const a0 = view.az, e0 = view.el;
          const delta = Math.atan2(Math.sin(az - a0), Math.cos(az - a0));
          if (reducedMotion) { view.az = a0 + delta; view.el = el; scheduleStage(); return; }
          const start = performance.now();
          const tick = now => {
            const t = Math.min(1, (now - start) / 180), ease = t * t * (3 - 2 * t);
            view.az = a0 + delta * ease; view.el = e0 + (el - e0) * ease;
            scheduleStage();
            cameraRun = t < 1 ? requestAnimationFrame(tick) : 0;
          };
          cameraRun = requestAnimationFrame(tick);
        };
        /* Otvárací pohľad si berie ten, ktorý patrí modelu. */
        const otvorPohlad = () => { const v = VIEWS_FOR().front; view.az = v.az; view.el = v.el; };
        const VIEWS_SOLTEC = {
          front:  { az: -0.62, el: 0.42 },   // the opening three-quarter view
          side:   { az: -0.05, el: 0.10 },   // straight along the long side
          corner: { az: 0.72,  el: 0.30 },   // from the other corner
          top:    { az: -0.62, el: 1.12 },
          under:  { az: -0.62, el: -0.16 }
        };
        /* Koverta má vlastné otvorenie. Rendery, ktoré k prístreškom robí sama,
           sú z odkvapovej strany, nižšie a viac spredu — zvod vychádza pri
           ľavom rohovom stĺpe. Kým sa model otváral zo Soltecového uhla,
           vyzeral vedľa nich ako iný výrobok, hoci geometria je tá istá. */
        const VIEWS_KOVERTA = {
          front:  { az: 0.82,  el: 0.22 },
          side:   { az: 0.05,  el: 0.10 },
          corner: { az: -0.70, el: 0.34 },
          top:    { az: 0.82,  el: 1.12 },
          under:  { az: 0.82,  el: -0.16 }
        };
        const VIEWS_FOR = () => (model().kvGeom ? VIEWS_KOVERTA : VIEWS_SOLTEC);
        const VIEWS = new Proxy({}, { get: (_, k) => VIEWS_FOR()[k] });
        /* How far the orbit may drop. Enough to look up into the soffit,
             not so far that the model turns inside out. */
        const EL_FLOOR = () => -0.2;

        /* Testovacie háčiky. Bez nich sa nedá strojovo overiť, či niektorý
           diel neprekrýva iný — a práve to bola pri tomto modeli najhoršia
           trieda chýb: plech strechy prerážal cez lemovanie a od oka to bolo
           vidieť len pri niektorých uhloch. Nič nekreslia ani nemenia, len
           sprístupnia kameru, prekreslenie a prepočet bodu na plátno.
           Test je v konfigurator/test/prekrytie.js. */
        try {
          window.SP_TEST = window.SP_TEST || {};
          window.SP_TEST.setView = (az, el) => { stopCamera(); view.az = az; view.el = el; viewTouched = true; };
          window.SP_TEST.redraw = () => { cachedGeometry = null; geometryPamat.clear(); renderAll(); };
          /* Len pre produktové rendre: oddialenie pod 100 %, aby sa do záberu
             zmestil celý tieň. Ovládanie na stránke ide od 100 % vyššie. */
          window.SP_TEST.setZoom = (z) => { manualZoom = z; cachedGeometry = null; geometryPamat.clear(); renderAll(); };
          window.SP_TEST.redrawStage = () => { drawStage(); };
          window.SP_TEST.snapshot = () => ({
            page: BIO.page, model: state.model, zoom: manualZoom, width: widthMM(), length: lengthMM(), height: state.height,
            /* Poloha kamery. Bez nej sa nedá overiť, či ťah myšou model naozaj
               otočil — a test plynulosti to overiť musí: keď ťah zhltne
               ovládanie na kresbe, nekreslí sa nič a rýchlosť vyjde skvele. */
            view: { az: view.az, el: view.el },
            louverT: state.louverT, sideOpen: { ...state.sideOpen },
            /* Ľavé líca stĺpov po dĺžke a hĺbka ich prierezu. Rozostup sa inak
               nedá zmerať inak než odčítaním pixelov z kresby. */
            posts: { xs: postXs(), d: postD(), carry: Number(model().post4) || null },
            geometryCache: canvas.dataset.geometryCache || null,
            price: priceLines(), frameColor: state.frameColor.ral, sides: { ...state.sides },
            picks: { ...state.picks }, extras: { ...state.extras },
            geometry: model().kvGeom ? {
              source: kvMeasured() ? kvMeasured().catalog : null,
              frameAxes: [kvOsnova().zad, kvOsnova().odk], purlinAxes: kvOsnova().vaz,
              postAxes: postXs().map((x, i, xs) => x + kvStlpRez(i, xs.length).d / 2),
              postSections: postXs().map((x, i, xs) => kvStlpRez(i, xs.length)),
              /* Každý stĺp, ktorý sa naozaj kreslí (so stenou sa rozostavenie mení). */
              postPlacements: kvMiestaStlpov().map((mi) => ({ x: mi.px, y: mi.py, d: mi.rz.d, w: mi.rz.w, row: mi.xi, side: mi.strana, end: mi.celo })),
              postCount: postCount(),
              wallMode: kvStenovyRezim(),
              postInset: kvMeasured() ? kvMeasured().postInset : Number(model().postInset) || 0,
              roof: { ...kvRoofRef() },
              accessoryAnchors: Object.fromEntries(
                ['rear', 'front', 'left', 'right'].map((side) => [side, kvWallAnchor(side)])
              ),
              accessories: lastKvAccessoryGeometry
                ? JSON.parse(JSON.stringify(lastKvAccessoryGeometry))
                : null
            } : null
          });
        } catch (e) {}
        /* Rasterise original faces with a perspective-correct depth buffer.
           No BSP fragments, centroid ordering or expanded polygon strokes can
           reveal a hidden steel member through another opaque member. */
        let depthPainter = null, cachedGeometry = null, sceneLife = null;
        /* Posledné tvary geometrie podľa kľúča. Koverta sa stavia podľa
           štvrtiny, z ktorej sa na ňu pozerá; s jedinou pamäťou sa pri každom
           prechode cez os postavila celá nanovo (~40 ms, na telefóne viac)
           a otáčanie v tých miestach trhlo. Osem stačí na všetky štvrtiny
           zhora aj zdola; pri zmene zostavy staré vypadnú samy. */
        const geometryPamat = new Map();
        let motionDetail = false, detailTimer = 0;
        /* Kým je prst alebo tlačidlo myši dole, model sa hýbe — o tom netreba
           rozhodovať podľa času. Časovač doostrenia sa preto počas ťahania
           vôbec nespúšťa; nasadí sa až po pustení. */
        let interacting = false;
        /* Rozlíšenie počas otáčania sa neurčuje natvrdo. Kým stroj stíha,
           kreslí sa aj v pohybe nadštandardne a hrany ostávajú rovné; až keď
           snímok trvá dlho, klesne na úsporné. Pevný nízky násobok znamenal,
           že aj výkonný počítač ukazoval počas ťahania zubaté čiary. */
        /* Stupne rebríka sú v riadkoch obrazu, nie v násobku veľkosti plátna.
           Násobok znamenal, že to isté „stredné" rozlíšenie stálo na malom
           plátne štvrtinu toho, čo na celej obrazovke — okno sa roztiahlo a
           pohyb spomalil, hoci sa na modeli nič nezmenilo. V riadkoch je cena
           stupňa rovnaká všade a 720p je naozaj stupeň, nie náhodný zlomok.
           Rad je 720 × {0,49; 0,6; 0,8; 1; 1,2; 1,5}; na doterajšom plátne
           720 × 540 px vychádzali tie isté stupne s odchýlkou do troch percent,
           takže sa nemení, čo slabý stroj unesie — mení sa, že nad ním je
           stupeň pomenovaný 720p a že sa nezdražuje s veľkosťou okna. */
        const MOTION_ROWS = [352, 432, 576, 720, 864, 1080];
        let motionScale = 4;                  // index do MOTION_ROWS
        const motionTimes = [];
        let settleFrames = 0;
        /* Spodný stupeň nie je jeden CSS pixel. Na stroji bez grafickej
           karty stojí snímok aj pri ňom vyše stovky milisekúnd, a vtedy je
           lepšie kresliť otáčanie mäkšie než po skokoch: rozmazané je len
           kým sa model hýbe, po pustení sa dokreslí ostro. Kto má GPU, na
           tieto stupne nikdy nespadne. */
        const motionStep = (ms) => ms > 90 ? 0 : ms > 45 ? 1 : ms > 26 ? 2
          : ms > 15 ? 3 : ms < 9 ? 5 : 4;
        const noteFrame = (ms) => {
          motionTimes.push(ms); if (motionTimes.length > 12) motionTimes.shift();
          /* Spomalenie sa uzná z jedného snímku, zrýchlenie až z mediánu.
             Kým sa aj na spomalenie čakalo na šesť snímkov, každé ťahanie na
             slabom stroji začínalo šiestimi najdrahšími snímkami, aké vie
             nakresliť — a práve tie divák vidí ako trhnutie hneď na začiatku
             pohybu, teda tam, kde najviac prekáža. Jeden snímok nad 60 ms je
             dosť na dôkaz, že stroj nestíha; opačne to neplatí, jeden rýchly
             snímok o výkone nesvedčí, tak sa nahor ide naďalej cez medián.
             Šesťdesiat, nie štyridsaťpäť, aby jediné zaseknutie na inak
             svižnom stroji kvalitu nezrazilo. */
          /* Snímok tesne po zmene rozlíšenia je drahý práve tou zmenou: plátno
             si prealokuje kresliaci buffer a scéna sa nahrá do nového. Keby
             sa podľa neho rozhodovalo, rebrík by reagoval na cenu vlastného
             kroku a hojdal sa medzi stupňami. Merané na telefóne pri jednom
             ťahaní: štyri zmeny rozlíšenia, medián snímku 16,7 ms a p95
             100 ms - čiže plynulé kreslenie a špičky presne na tých zmenách.
             Po kroku sa preto pár snímkov nemeria vôbec. */
          if (settleFrames > 0) { settleFrames--; return; }
          motionTimes.push(ms); if (motionTimes.length > 14) motionTimes.shift();
          const stepTo = (want) => { motionScale = want; motionTimes.length = 0; settleFrames = 4; };
          if (ms > 60) {
            const hned = motionStep(ms);
            if (hned < motionScale) return stepTo(hned);
          }
          /* Nahor sa ide z dlhšej vzorky než predtým, aby jedno ťahanie
             neprešlo cez tri stupne. */
          if (motionTimes.length < 10) return;
          const sorted = motionTimes.slice().sort((a, b) => a - b);
          const want = motionStep(sorted[sorted.length >> 1]);
          /* Nahor po jednom stupni. Skok z najnižšieho rovno na najvyšší
             znamenal, že sa stroj otestoval najdrahším snímkom a hneď spadol
             späť — divák z toho videl, ako sa obraz počas jedného ťahania
             preostruje a rozmazáva dokola. */
          if (want > motionScale) return stepTo(motionScale + 1);
          if (want !== motionScale) stepTo(want);
        };
        /* To isté pre zastavený snímok. Ten sa kreslí raz a smie stáť viac,
           lebo z neho zákazník číta tvar profilu — ale ani on nesmie zabiť
           slabý stroj. Násobok je oproti natívnym pixelom displeja, nie
           oproti CSS: na 2× displeji je 2,0 dvojnásobné prevzorkovanie. */
        let stillScale = 2.2;
        const stillTimes = [];
        const noteStill = (ms) => {
          stillTimes.push(ms); if (stillTimes.length > 6) stillTimes.shift();
          if (stillTimes.length < 3) return;
          const sorted = stillTimes.slice().sort((a, b) => a - b);
          const median = sorted[sorted.length >> 1];
          const want = median > 320 ? 1.3 : median > 180 ? 1.7 : median < 90 ? 2.2 : 2;
          if (want !== stillScale) { stillScale = want; stillTimes.length = 0; }
        };
        /* ==================================================== SKUTOČNÉ 3D
           Doterajší maliar dostáva plochy už premietnuté do roviny a s farbou
           vypočítanou na procesore. Tu ide na grafickú kartu geometria vo
           svetových súradniciach aj s normálami a materiálmi; svetlo, tiene,
           zatienenie aj odrazy sa počítajú tam. Dva dôsledky: scéna vyzerá
           ako výrobok a nie ako výkres, a otočenie modelu je zmena jednej
           matice namiesto prepočtu dvestotisíc čísel na snímok. */
        let painter3D = null, klucSiete = null;

        /* Z akého materiálu je plocha. Geometria pozná farbu a pár príznakov;
           z nich sa dá druh povrchu určiť spoľahlivo, lebo v tejto scéne
           platí: priehľadné je sklo, veľmi svetlé je strešný plech alebo
           podhľad a zvyšok je prášková farba. Drevo a natreté diely sa
           hlásia samy (dreveneTony, lakoveTony), z odtieňa sa nehádajú. */
        const triedaMaterialu = (face) => {
          const M = window.KvRender3D.MATERIALY;
          if ((face.kulisa || face.stena) && face.mat3d && M[face.mat3d]) return M[face.mat3d];
          if (face.bg) return M.dlazba;
          if (face.material === 'zinc') return M.zinok;
          if (face.material === 'zincmat') return M.zinokMat || M.zinok;
          if (face.material === 'latka') return M.latka || M.lak;
          /* Lemovanie je dlhá zvislá plocha natretá tou istou farbou ako
             rám. S leskom laku zrkadlila svetlý opar pri horizonte a spredu
             pôsobila ako zadymený pás inej farby (hlásenie majiteľa). */
          if (face.material === 'fascia' && M.lakMat) return M.lakMat;
          const text = String(face.sourceFill || '');
          const c = window.KvRender3D.rozlozFarbu(text);
          if (c[3] < 0.96) return M.sklo;
          /* Jas v lineárnom priestore. Biely plech strechy a podhľadu je nad
             0,55; prášková farba rámu býva pod 0,10. */
          const jas = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
          if (face.decal) return M.lak;
          const natrete = lakoveTony.has(text);
          if (dreveneTony.has(text) && !natrete) return M.drevo;
          if (jas > 0.42 && !natrete) return M.panel;
          /* Na hliníku Soltecu je odraz okolia výraznejší než na oceli. */
          return model().kvGeom ? M.lak : M.elox;
        };

        /* Či je skutočné 3D k dispozícii, musí byť jasné ešte pred stavbou
           geometrie — podľa toho sa totiž stavia inak. */
        const pripravPainter3D = () => {
          if (painter3D !== null) return painter3D;
          /* Núdzový vypínač. `?render=klasika` vráti doterajší hĺbkový maliar —
             pre prípad, že by sa na nejakom stroji ukázal problém, ktorý sa
             inak nedá obísť, a pre porovnanie oboch ciest pri ladení. */
          try {
            if (/[?&]render=klasika\b/.test(location.search)) { painter3D = false; return false; }
          } catch (e) {}
          if (!window.KvRender3D) { painter3D = false; return false; }
          const surface = document.createElement('canvas');
          const r = window.KvRender3D.vytvor(surface);
          if (!r) { painter3D = false; return false; }
          cfgRoot.querySelectorAll('[data-sp-render3d]').forEach((n) => n.remove());
          surface.className = 'sp-stage__depth';
          surface.setAttribute('data-sp-render3d', '');
          surface.setAttribute('aria-hidden', 'true');
          canvas.insertAdjacentElement('afterend', surface);
          canvas.replaceChildren();
          surface.addEventListener('webglcontextlost', (event) => {
            event.preventDefault();
            surface.hidden = true;
            painter3D = false;
            scheduleStage();
          }, false);
          painter3D = { r, surface, stupen: 2, casy: [], poslednyCas: 0 };
          /* Ladiaci prístup k vykresľovaču: `__KV3D_DEBUG.ladenie = 1..9`
             vymení hotový obraz za jednu zložku (tieň, normála, albedo). */
          try { window.__KV3D_DEBUG = r; } catch (e) {}
          return painter3D;
        };

        /* Reálna scéna (scene-prostredie.js). Štúdio je predvolené; iná scéna
           sa zapne voľbou v paneli scény alebo parametrom `?scena=dom`.
           Modul aj obrázky sa načítajú až pri prvom zapnutí, takže štúdio
           nestojí ani bajt navyše. */
        const prostredie = { scena: 'studio', nastavene: 'studio', nacitava: null, modul: null };
        try {
          const m = /[?&]scena=(dom|zahrada|studio)\b/.exec(location.search);
          if (m) prostredie.scena = m[1];
        } catch (e) {}
        const modulProstredia = () => {
          if (window.KvProstredie) return Promise.resolve(window.KvProstredie);
          if (!prostredie.modul) prostredie.modul = new Promise((ok, chyba) => {
            const sc = document.createElement('script');
            /* Prívesok ?v= berie z konfigurátora, aby prehliadač po zmene
               nevzal starú verziu zo svojej pamäte. */
            const hl = new URL(document.querySelector('script[src*="soltec-premium.js"]').src);
            /* V téme Shopify majú súbory konfigurátora predponu kfg-. */
            const predpona = /\/kfg-soltec-premium\.js$/.test(hl.pathname) ? 'kfg-' : '';
            sc.src = new URL(predpona + 'scene-prostredie.js' + hl.search, hl).href;
            sc.onload = () => (window.KvProstredie ? ok(window.KvProstredie) : chyba(new Error('prostredie')));
            sc.onerror = chyba;
            document.head.appendChild(sc);
          });
          return prostredie.modul;
        };
        const nastavScenu = (scena) => {
          prostredie.scena = scena;
          scheduleStage();
        };
        try { window.SP_TEST.setScena = nastavScenu; window.SP_TEST.scena = () => prostredie.nastavene; } catch (e) {}
        cfgRoot.addEventListener('kv-prostredie', (e) => {
          const sc = e.detail && e.detail.scena;
          if (sc === 'studio' || sc === 'dom' || sc === 'zahrada') nastavScenu(sc);
        });
        /* Slabší stroj dostane reálnu scénu odľahčenú: bez kariet listov
           a trsov trávy (to je väčšina trojuholníkov aj priehľadných
           pixelov). Štúdio je pre všetkých rovnaké. */
        const slabyStroj = Number(navigator.deviceMemory || 8) <= 4 && Number(navigator.hardwareConcurrency || 8) <= 4;
        /* Kulisy podľa obalu stavby. Zozadu domu sa nekreslia vôbec — dom
           nemá zadnú stenu a kamera by videla dovnútra. */
        /* Kulisy sa stavajú len pri zmene. Kým sa volali v každom snímku,
           stálo stavanie domu, stromov a plota ~4 ms na snímok aj počas
           otáčania — na telefóne to bola polovica rozpočtu snímku a pohyb
           sekal. Teraz sa výsledok drží, kým sa nezmení stavba ani scéna. */
        let kulisyPamat = null;
        const kulisyPreZaber = (faces, smer) => {
          if (prostredie.nastavene === 'studio' || !window.KvProstredie) return { plochy: [], dlazba: null, kluc: '' };
          if (kulisyPamat && kulisyPamat.faces === faces && kulisyPamat.scena === prostredie.nastavene) return kulisyPamat.vysledok;
          /* Obal je samotná stavba. Steny štúdia doň nepatria: posunuli by
             fasádu, výšku domu aj dosah kamery o presah steny. */
          let obal = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
          for (const f of faces) if (!f.bg && !f.houseWall && f.w) for (const q of f.w) for (let k = 0; k < 3; k++) {
            if (q[k] < obal[k]) obal[k] = q[k];
            if (q[k] > obal[k + 3]) obal[k + 3] = q[k];
          }
          if (!Number.isFinite(obal[0])) return { plochy: [], dlazba: null, kluc: '' };
          const walls = (placement && placement().walls) || [];
          /* Steny, na ktoré je stavba pripevnená (pri stene, v rohu, medzi
             stenami). Rovinu, rozsah a výšku berú zo stien štúdia, takže
             sa stavby dotýkajú presne tam, kde v štúdiu. Stenu, za ktorou
             je kamera, rozplynie shader (inak by zakryla výrobok) — bez
             prestavby siete. Sklenená stena ostáva zo štúdia. */
          const steny = [];
          for (const f of faces) {
            if (!f.houseWall || !f.w || /^rgba/.test(String(f.sourceFill || ''))) continue;
            const n = f.normal || [0, 0, 0];
            const pozdlzX = Math.abs(n[1]) > 0.5;
            const us = f.w.map((q) => q[pozdlzX ? 0 : 1]);
            steny.push({
              n: [Math.round(n[0]), Math.round(n[1]), 0],
              v: f.w[0][pozdlzX ? 1 : 0],
              a: Math.min(...us), b: Math.max(...us),
              vyska: Math.max(...f.w.map((q) => q[2]))
            });
          }
          /* Rovnaký vstup dá rovnaké kulisy aj pri novom poli plôch —
             vrátia sa tie isté, bez stavania a bez prestavby siete. */
          const vstup = [prostredie.nastavene, obal.map((x) => Math.round(x)).join(','),
            JSON.stringify(steny), walls.join(','), slabyStroj, String(BIO.page || '')].join('|');
          if (kulisyPamat && kulisyPamat.vstup === vstup) {
            kulisyPamat.faces = faces;
            return kulisyPamat.vysledok;
          }
          const k = window.KvProstredie.kulisy(prostredie.nastavene, obal, {
            steny,
            /* Polomer obletu kamery: stromy a plot musia stáť za ním, inak
               by nimi kamera pri otáčaní prešla. */
            dosahKamery: Math.max(obal[3] - obal[0], obal[4] - obal[1], obal[5] - obal[2]) * 2.9,
            naStene: walls.indexOf('rear') > -1,
            lite: slabyStroj,
            /* Tá istá rodina, pre ktorú panel scény ponúka auto. */
            prijazd: /^(carport|koverta)$/.test(String(BIO.page || ''))
          });
          /* Dom je uzavretý a zakrývajúce kulisy rozplynie vykresľovač —
             pri obletení sa preto nič neodoberá ani nestavia nanovo. */
          k.kluc = prostredie.nastavene;
          kulisyPamat = { faces, scena: prostredie.nastavene, vstup, vysledok: k };
          return k;
        };

        const paint3D = (faces, camera) => {
          if (!pripravPainter3D()) return false;
          const { r, surface } = painter3D;
          if (prostredie.scena !== prostredie.nastavene && !prostredie.nacitava) {
            const ciel = prostredie.scena;
            prostredie.nacitava = (ciel === 'studio' ? Promise.resolve(null)
              : modulProstredia().then((m) => m.nacitaj(ciel, { lite: slabyStroj })))
              .then((p) => { r.nastavProstredie(p); prostredie.nastavene = p ? ciel : 'studio'; })
              .catch(() => { r.nastavProstredie(null); prostredie.nastavene = 'studio'; prostredie.scena = 'studio'; })
              .then(() => { prostredie.nacitava = null; klucSiete = null; scheduleStage(); });
          }
          /* Doostrovanie z predchádzajúceho pohľadu už neplatí — nový snímok
             kreslí niečo iné. */
          if (painter3D.doostr) { cancelAnimationFrame(painter3D.doostr); painter3D.doostr = 0; }
          const cssW = Math.max(1, canvas.clientWidth), cssH = Math.max(1, canvas.clientHeight);
          /* Kreslí sa v pixeloch displeja. MSAA rieši hrany, takže
             prevzorkovanie navyše by už len stálo výkon.

             V pohybe sa ide nižšie. Nie kvôli lenivosti: pri otáčaní je
             rozhodujúci počet snímok za sekundu, nie ostrosť jedného z nich,
             a oko rozdiel v rozlíšení počas pohybu nezachytí. Po pustení sa
             scéna prekreslí naplno. Rovnaký princíp mal aj doterajší maliar;
             tu je len navrch adaptívny krok, ktorý sa sám prispôsobí stroju. */
          const vPohybe = motionDetail;
          /* Pamäť a počet jadier nehovoria, ako rýchlo kreslí grafika.
             Začíname v plnej kvalite. Rozlíšenie sa mení medzi ťahmi,
             aby sa počas otáčania nezahodila história vyhladzovania. */
          if (painter3D.hustotaStrop === undefined) {
            painter3D.hustotaStrop = (window.devicePixelRatio || 1) >= 2.5 ? 3 : 2;
          }
          if (!vPohybe && painter3D.hustotaNavrh) {
            painter3D.hustotaStrop = painter3D.hustotaNavrh;
            painter3D.hustotaNavrh = 0;
          }
          let dpr = Math.max(1, Math.min(painter3D.hustotaStrop, window.devicePixelRatio || 1));
          /* V pokoji vždy plné rozlíšenie displeja. Strop pre slabší stroj
             (1,5) platí len počas otáčania — zastavený obraz sa inak kreslil
             v 1,5 a prehliadač ho na Retine rozťahoval na 2: rám aj lamely
             strechy boli rozmazané. Zastavený snímok sa kreslí raz, takže
             plné rozlíšenie ho nespomalí. */
          if (!vPohybe) {
            const displej = window.devicePixelRatio || 1;
            dpr = Math.max(dpr, Math.max(1, Math.min(displej, displej >= 2.5 ? 3 : 2)));
          }
          /* Hustota nad 2 len do rozumnej plochy plátna: na celej obrazovke
             telefónu by plátno v hustote 3 so štvornásobným MSAA zabralo
             v grafickej pamäti stovky megabajtov a prehliadač by ho zhodil. */
          if (dpr > 2) dpr = Math.max(2, Math.min(dpr, Math.sqrt(1.3e6 / Math.max(1, cssW * cssH))));
          if (!vPohybe) { painter3D.casy.length = 0; painter3D.poslednyCas = 0; }
          const w = Math.max(2, Math.round(cssW * dpr));
          const h = Math.max(2, Math.round(cssH * dpr));
          if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }
          /* Šírka aj výška zvlášť: pri celej obrazovke na širokom monitore sa
             mení len výška. Plátno vtedy ostalo v starej výške a model bol
             roztiahnutý, kým sa nezmenila aj šírka. */
          if (surface.style.width !== cssW + 'px' || surface.style.height !== cssH + 'px') {
            surface.style.width = cssW + 'px';
            surface.style.height = cssH + 'px';
          }
          surface.hidden = false;

          /* Sieť sa prestavia len vtedy, keď sa zmenila geometria. Pri
             otáčaní sa na kartu neposiela ani bajt navyše. */
          const kul = kulisyPreZaber(faces, camera.smer);
          const kluc = camera.geometryKey + '|' + kul.kluc;
          if (r.prostredie) r.prostredie.dlazba = kul.dlazba;
          if (kluc !== klucSiete) {
            /* Nálepka s logom (decal) potrebuje textúru, ktorú 3D vykresľovač
               nemá — kreslil ju ako prázdny biely obdĺžnik a na stĺpe
               vyzerala ako chyba. Kým textúru nevie, nálepka sa v 3D vynechá. */
            /* V reálnej scéne domovú stenu stavby nahrádza fasáda kulís. */
            const vlastne = prostredie.nastavene === 'studio' ? faces
              : faces.filter((f) => !f.houseWall || f.stenaSklo);
            r.nastavScenu(vlastne.filter((f) => !f.decal).concat(kul.plochy), triedaMaterialu, kluc);
            klucSiete = kluc;
          }

          /* Kamera sa neprepočítava na pixely. `VW`, `scale`, `ox` a `oy` sú
             v súradniciach výrezu SVG, nie v pixeloch plátna — a zrezaný ihlan
             z nich vychádza v pomeroch, ktoré sú na rozlíšení nezávislé.
             Prenásobenie hustotou displeja model o kúsok posunulo; na obraze
             to nebolo vidieť, ale test prekrytia čítal pixel vedľa a hlásil
             lemovanie zakryté strechou. Rozlíšenie patrí len do `kresli`. */
          r.nastavKameru({
            VW: camera.VW, VH: camera.VH, scale: camera.scale,
            ox: camera.ox, oy: camera.oy,
            DIST: camera.DIST, target: camera.target, smer: camera.smer
          });
          r.nastavSvetlo({ zamracene: camera.zamracene ? 1 : 0 });
          /* Pod horizontom je kamera pod rovinou zeme a dlažba, stokrát
             väčšia než stavba, by vyplnila celý záber. Nekreslí sa — ale
             ostáva v sieti, takže sa pri prechode cez horizont nemusí
             prestavovať geometria. */
          /* V reálnej scéne rozhoduje skutočná výška oka nad zemou, nie
             smer kamery: cieľ je v polovici výšky stavby, takže kamera mierne
             pod ním je stále nad trávnikom a zem má ostať. Pod zemou zmizne
             aj všetko okolo (stromy, kríky, plot, dom) — zospodu by viseli
             vo vzduchu a zakrývali by spodok strechy. */
          if (prostredie.nastavene !== 'studio' && camera.target) {
            const okoZ = camera.target[2] + camera.DIST * camera.smer[2];
            r.kresliPodklad = okoZ > 60;
          } else {
            r.kresliPodklad = camera.smer[2] > 0.01;
          }
          /* V pohybe ide o plynulosť, v pokoji o obraz. Prepínač je ten istý
             `motionDetail`, ktorý doteraz znižoval rozlíšenie. */
          r.nastavKvalitu(motionDetail, painter3D.stupen);

          /* Autá, posedenie, dopadový tieň a dážď majú vlastný vykresľovač.
             Kreslia sa do tej istej vyrovnávacej pamäte ako konštrukcia,
             takže sa im hĺbka aj vyhladzovanie zhodujú. Kamera im ide ako
             matica — ich `project` ju vie prevziať. */
          r.kresliNavyse = sceneLife ? (faza, gl, kam) => {
            const opis = {
              VW: camera.VW, VH: camera.VH, scale: camera.scale,
              ox: camera.ox, oy: camera.oy, DIST: camera.DIST,
              near: kam.near, far: kam.far, mvp: kam.pohladProjekcia, hdr: 1,
              obloha: kam.obloha || null, slnko: kam.slnko || null, tienMapa: kam.tienMapa || null
            };
            if (faza === 'nepriehladne') sceneLife.draw(gl, opis);
            else if (faza === 'normaly') { if (sceneLife.drawNormalMask) sceneLife.drawNormalMask(gl, opis); }
            else sceneLife.draw(gl, opis, true);
          } : null;
          /* Prázdna scéna nič nekreslí a vykresľovač si potom ušetrí
             dekódovanie konštrukcie uprostred snímku. */
          if (r.kresliNavyse && sceneLife.needsDraw) r.kresliNavyse.aktivne = sceneLife.needsDraw();
          /* Skutočný tieň áut (len reálna scéna): vykresľovač si ho vypýta
             pri kreslení tieňovej mapy. */
          if (r.kresliNavyse && sceneLife.drawShadow) {
            r.kresliNavyse.tien = (gl, matica) => sceneLife.drawShadow(gl, matica);
            r.kresliNavyse.tienPodpis = () => sceneLife.shadowKey();
          }
          canvas.dataset.renderer = 'webgl2-pbr';
          if (!prostredie.riadok) {
            const riadok = cfgRoot.querySelector('[data-scene-envrow]');
            if (riadok) { riadok.hidden = false; prostredie.riadok = riadok;
              riadok.querySelectorAll('[data-scene-env]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.sceneEnv === prostredie.scena))); }
          }
          /* Testy aj ladenie čítajú počet plôch z tohto atribútu. */
          canvas.dataset.faceCount = String(faces.length);
          /* Dva údaje pre kontroly, nie pre diváka: z akých materiálov je
             záber zložený a či nejaká plocha vyšla nezmyselne. Ten druhý
             prejde každý vrchol každej plochy, takže sa počíta len zo
             zastaveného záberu — ten sa dokreslí hneď po pustení a kontroly
             ho čítajú práve z neho. */
          if (!vPohybe) {
            window.SP_TEST.renderMaterials = [...new Set(faces.map((f) => f.sourceFill))];
            canvas.dataset.invalidFaceCount = String(faces.filter(
              (f) => !f.w || f.w.length < 3 || f.w.some((q) => q.some((v) => !Number.isFinite(v)))).length);
          }
          try { window.__KV3D_FACES = faces; } catch (e) {}
          const hotovo = r.kresli(w, h);

          /* Doostrovanie. Po zastavení sa ten istý pohľad nakreslí ešte
             niekoľkokrát, zakaždým posunutý o zlomok pixela, a snímky sa
             spriemerujú. Nie je to okrasa: vlna trapézového plechu má na
             obrazovke menej než pixel na rebro a štyri vzorky vyhladzovania
             z nej spravia bodky — raz sa trafí vrch rebra, raz jeho tmavý
             bok. Odmerané na zábere prístrešku: zo 66 bodiek, ktoré sa od
             okolia líšili o takmer polovicu jasu, ostane zopár na hranici
             viditeľnosti.

             Beží to len v pokoji a len pokiaľ sa nič nedeje; prvý pohyb
             myšou ho zruší. Rozpočet času aj počet snímok sú zhora
             obmedzené, aby na slabšom stroji nebežalo doostrovanie dlhšie,
             než trvá pohľad naň. */
          if (hotovo && !vPohybe && r.maxDoostrenia > 1) {
            let vzorka = 1;
            let predoslyRamec = 0;
            let strop = r.maxDoostrenia;
            const zaciatok = performance.now();
            const krok = (teraz) => {
              painter3D.doostr = 0;
              if (motionDetail || !painter3D) return;
              /* Cena jednej vzorky sa nedá prečítať z trvania volania —
                 volania na grafickú kartu sa vracajú hneď a kreslí sa až
                 potom. Povie ju odstup dvoch po sebe idúcich snímok
                 doostrovania, rovnako ako pri samoladení nižšie.

                 Na stroji bez grafickej karty stojí jedna vzorka desatiny
                 sekundy. Dvanásť ich znamená držať vlákno niekoľko sekúnd
                 po tom, čo človek pustil myš: obraz sa dokresľuje dlhšie,
                 než trvá pohľad naň, a stránka medzitým nereaguje. Strop
                 sa preto sťahuje podľa toho, čo stroj stíha. Kde je
                 doostrenie lacné, beží celé — tam je práve na to, aby sa
                 vlna plechu nerozpadla na bodky. */
              /* Stupne sú jemnejšie než kedysi (2 / 3 / plno). Pri
                 notebooku s integrovanou grafikou, ktorý kreslí snímok za
                 70 ms, dávali tri vzorky — a z troch vzoriek je hrana
                 profilu stále schodovitá. Každá vzorka je vo vlastnom
                 snímku prehliadača, stránka medzi nimi reaguje a prvý
                 pohyb doostrovanie zruší. Stroj bez grafickej karty
                 (stovky ms na snímok) dostane štyri. */
              /* Na hustom displeji by prvé ťahanie muselo čakať na
                 osem pomalých snímok. Náklady už poznáme z doostrenia.
                 Dve pomalé vzorky stačia na úvodný odhad, ďalej
                 rozhoduje len skutočná rýchlosť pri otáčaní. */
              if (dpr > 1.5 && !painter3D.odmeranyPohyb && !document.hidden) {
                const cas = teraz - (predoslyRamec || zaciatok);
                painter3D.pomale = cas > 50 ? (painter3D.pomale || 0) + 1 : 0;
                if (painter3D.pomale >= 2) painter3D.hustotaStrop = 1.5;
              }
              if (predoslyRamec) {
                const odstup = teraz - predoslyRamec;
                if (odstup > 250) strop = Math.min(strop, 4);
                else if (odstup > 100) strop = Math.min(strop, 10);
                else if (odstup > 40) strop = Math.min(strop, 12);
              }
              predoslyRamec = teraz;
              if (!r.kresli(w, h, vzorka)) return;
              vzorka++;
              if (vzorka < strop && performance.now() - zaciatok < 2500) {
                painter3D.doostr = requestAnimationFrame(krok);
              }
            };
            painter3D.doostr = requestAnimationFrame(krok);
          }
          /* Samoladenie. Meria sa odstup dvoch po sebe idúcich snímok, nie
             trvanie volania: volania na grafickú kartu sa vracajú hneď a
             skutočná práca prebehne až potom, takže z ich dĺžky sa výkon
             prečítať nedá. Odstup snímok ho povie presne. Cieľ je pod 22 ms,
             čo je plynulé otáčanie; medián z ôsmich preto, aby jeden zaseknutý
             snímok nezhodil kvalitu celej scény. */
          if (vPohybe && hotovo) {
            const teraz = performance.now();
            const odstup = painter3D.poslednyCas ? teraz - painter3D.poslednyCas : 0;
            painter3D.poslednyCas = teraz;
            const c = painter3D.casy;
            if (odstup > 0 && !document.hidden) c.push(odstup);
            if (c.length > 8) c.shift();
            if (c.length === 8) {
              painter3D.odmeranyPohyb = true;
              const m = c.slice().sort((a, b) => a - b)[4];
              /* Dve nezávislé rýchle série zabránia kolísaniu.
                 Pri poklese pod 45 snímok za sekundu uberieme hneď. */
              c.length = 0;
              painter3D.rychle = m < 17 ? (painter3D.rychle || 0) + 1 : 0;
              if (m > 22 || painter3D.rychle >= 2) {
                const krok = m > 50 ? -2 : m > 22 ? -1 : 1;
                painter3D.stupen = Math.max(0, Math.min(2, painter3D.stupen + krok));
                painter3D.hustotaNavrh = [1.5, 2, 3][painter3D.stupen];
                painter3D.rychle = 0;
              }
            }
          }
          return hotovo;
        };

        const paintDepth = (faces, camera) => {
          if (depthPainter === false) return false;
          if (!depthPainter) {
            const surface = document.createElement('canvas');
            /* Scéna sa nekreslí rovno na plátno, ale do vlastnej textúry vo
               vyššom rozlíšení, ktorú si sami zmenšíme (nižšie `resolve`).
               Dôvod: zmenšovanie necháva prehliadač a ten to robí zle. Pri
               2,5:1 ostanú zo šikmých hrán schody, pri 4:1 vyzerá obraz ako
               bez vyhladzovania vôbec — merané na tom istom zábere trapézovej
               strechy, ktorá je zo šikmých hrán celá. Vlastný filter započíta
               každý vykreslený pixel, nie iba tie, ktoré si prehliadač vyberie.
               Na zastavený snímok teda MSAA netreba — do hlavného buffra ide
               už len hotový obdĺžnik a viacnásobné vzorkovanie obdĺžnika nemá
               čo vyhladiť. Počas otáčania sa však kreslí rovno na plátno bez
               tej medzitextúry, a práve tam boli hrany zubaté. MSAA je preto
               zapnuté: v pohybe vyhladzuje skutočnú geometriu a v pokoji stojí
               dva trojuholníky navyše. */
            const gl = surface.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
            if (!gl) { depthPainter = false; return false; }
            const compile = (type, source) => {
              const shader = gl.createShader(type);
              gl.shaderSource(shader, source); gl.compileShader(shader);
              if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
              return shader;
            };
            const program = gl.createProgram();
            const vs = compile(gl.VERTEX_SHADER, 'attribute vec4 position; attribute vec4 color; attribute float pattern; attribute vec2 texUV; varying mediump vec2 uv; varying lowp vec4 tint; varying lowp float mesh; void main(){gl_Position=position;tint=color;mesh=pattern;uv=texUV;}');
            const fs = compile(gl.FRAGMENT_SHADER, 'precision mediump float; uniform sampler2D decal; varying mediump vec2 uv; varying lowp vec4 tint; varying lowp float mesh; void main(){vec4 c=tint;if(mesh>1.5){gl_FragColor=texture2D(decal,uv);return;}if(mesh>0.5){vec2 uv=fract(gl_FragCoord.xy/vec2(14.0,8.0));float d=abs(uv.x-0.5)+abs(uv.y-0.5);c.rgb*=mix(0.65,1.18,1.0-smoothstep(0.045,0.09,abs(d-0.5)));}gl_FragColor=c;}');
            gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
            gl.deleteShader(vs); gl.deleteShader(fs);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
            /* Zmenšovací priechod. Štyri odbery s lineárnym filtrom, položené
               do stredov štyroch kvadrantov výsledného pixela: každý odber sám
               spriemeruje svoj blok, takže štyri odbery pokryjú celú plochu aj
               pri štvornásobnom zmenšení. Priemeruje sa s krytím zarátaným do
               farby a až potom sa delí späť — inak by na priehľadnom okraji
               presiakla farba spod nuly. */
            const rprog = gl.createProgram();
            const rvs = compile(gl.VERTEX_SHADER, 'attribute vec2 corner; varying vec2 vUV; void main(){vUV=corner*0.5+0.5;gl_Position=vec4(corner,0.0,1.0);}');
            const rfs = compile(gl.FRAGMENT_SHADER, 'precision mediump float; uniform sampler2D src; uniform vec2 step; varying vec2 vUV; vec4 tap(vec2 o){vec4 t=texture2D(src,vUV+o);return vec4(t.rgb*t.a,t.a);} void main(){vec4 a=tap(vec2(-step.x,-step.y))+tap(vec2(step.x,-step.y))+tap(vec2(-step.x,step.y))+tap(vec2(step.x,step.y));a*=0.25;gl_FragColor=a.a>0.0015?vec4(a.rgb/a.a,a.a):vec4(0.0);}');
            gl.attachShader(rprog, rvs); gl.attachShader(rprog, rfs); gl.linkProgram(rprog);
            gl.deleteShader(rvs); gl.deleteShader(rfs);
            if (!gl.getProgramParameter(rprog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(rprog));
            const quad = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, quad);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
            /* WebGL used to live in an SVG foreignObject. That makes Chromium
               composite the whole SVG/HTML boundary on every orbit frame. Keep
               the SVG as the accessible interaction surface and background,
               but put the raster in its own layer in the stage stacking
               context. The canvas never handles input, so all existing wheel,
               pointer and keyboard behaviour continues to belong to the SVG. */
            cfgRoot.querySelectorAll('[data-sp-depth-canvas]').forEach((node) => node.remove());
            surface.className = 'sp-stage__depth';
            surface.setAttribute('data-sp-depth-canvas', '');
            surface.setAttribute('aria-hidden', 'true');
            canvas.insertAdjacentElement('afterend', surface);
            canvas.replaceChildren();
            surface.addEventListener('webglcontextlost', (event) => {
              event.preventDefault();
              surface.hidden = true;
              depthPainter = false;
              scheduleStage();
            });
            surface.addEventListener('webglcontextrestored', () => {
              surface.remove();
              depthPainter = null;
              scheduleStage();
            });
            depthPainter = { gl, program, surface, cssWidth: 0, cssHeight: 0,
              rprog, quad,
              rcorner: gl.getAttribLocation(rprog, 'corner'),
              rsrc: gl.getUniformLocation(rprog, 'src'),
              rstep: gl.getUniformLocation(rprog, 'step'),
              fbo: gl.createFramebuffer(), fboTex: gl.createTexture(),
              fboDepth: gl.createRenderbuffer(), fboW: 0, fboH: 0,
              /* Najväčší buffer, aký ovládač unesie. Pýtame sa naň raz pri
                 vzniku kontextu: `gl.getParameter` je synchrónna otázka do
                 ovládača a volaná na každom snímku zrazila kreslenie z 17 ms
                 na stovky. */
              maxSide: Math.max(1024, Math.min(8192, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096)),
              position: gl.getAttribLocation(program, 'position'), color: gl.getAttribLocation(program, 'color'), pattern: gl.getAttribLocation(program, 'pattern'), texUV: gl.getAttribLocation(program, 'texUV') };
            const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
            gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
            depthPainter.decal = texture;
            const logo=new Image();logo.onload=()=>{
              gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
              gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,logo);scheduleStage();
            };
            logo.src=new URL('koverta-decal.svg',document.querySelector('script[src*="soltec-premium.js"]').src).href;
          }
          const { gl, program, surface, position, color, pattern, texUV, maxSide } = depthPainter;
          const { VW, VH, scale, ox, oy, DIST } = camera;
          /* Kreslí sa nad natívnym rozlíšením displeja, nie nad CSS pixelmi.
             Pevný dvojnásobok znamenal na 2× displeji presne natívne rozlíšenie
             a na 3× telefóne dokonca menej — model bol rozmazaný a tenké hrany
             lemovania sa rozpadli. Násobok teraz vychádza z devicePixelRatio,
             počas otáčania klesne kvôli plynulosti a po zastavení sa dokreslí
             ostrý snímok. Plocha je zhora obmedzená, aby veľké okno na 3×
             displeji nevyrobilo buffer, ktorý ovládač odmietne. */
          const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
          /* Zastavený snímok sa kreslí v celočíselnom násobku fyzických
             pixelov displeja. Nie kvôli výkonu — kvôli obrazu. Zmenšenie
             2,5:1 si prehliadač neodfiltruje: zo šikmých hrán, a trapézová
             strecha je z nich celá, ostanú schody. Pri 2:1 zmenší správne a
             tie isté rebrá sú súvislé; porovnané na tom istom zábere. Vyššie
             prevzorkovanie preto obraz nezlepšuje, ak nesedí na celé pixely —
             pri 4:1 vyzeral rovnako zubato ako bez vyhladzovania. Vedľajší
             účinok je, že 2× je aj lacnejšie než doterajších 2,5×. */
          let ratio = motionDetail
            ? Math.max(0.5, MOTION_ROWS[motionScale] / Math.max(1, canvas.clientHeight))
            : dpr * (dpr >= 2 ? 2 : (stillScale >= 2 ? 4 : 2));
          /* Na hustom displeji sa počas otáčania neprevzorkováva nad vlastné
             pixely displeja. Telefón s pomerom 2,75 kreslil pohyb v 1,7-násobku
             svojich pixelov, kým zastavený snímok má dvojnásobok - pohyb tak
             stál takmer to isté čo ostrý záber a celý zmysel pohybového režimu
             sa strácal. Jeden pixel displeja na jeden CSS pixel je na telefóne
             ostré dosť; ostrosť naviac sa dokreslí po pustení. */
          if (motionDetail && dpr >= 2) ratio = Math.min(ratio, dpr);
          /* Pri otáčaní nesmie obraz klesnúť pod natívne pixely obrazovky.
             Rebrík išiel až na 352 riadkov a na bežnom notebooku sa model
             počas ťahania rozmazal a plochy (ZIP roleta, panely) boli
             fľakaté — zákazník to videl ako nekvalitný obraz. Radšej o pár
             snímok menej než rozmazaný model. */
          if (motionDetail) ratio = Math.max(ratio, Math.min(dpr, 1.5));
          /* Strop bol pevných 7,2 Mpx. Na 2× displeji cez celú obrazovku to
             stlačilo zastavený snímok na sotva 1,2-násobok natívneho
             rozlíšenia a na šikmých hranách profilu bolo vidieť schodíky —
             presne tá „rasterizácia". Rozhodovať má hardvér, nie odhad:
             ovládač povie, aký veľký buffer unesie, a plošný strop ostáva
             len ako poistka proti pomalému kresleniu. */
          const MAX_PIXELS = 1.4e7;
          const cssWidth = Math.max(1, canvas.clientWidth);
          const cssHeight = Math.max(1, canvas.clientHeight);
          const over = (cssWidth * ratio) * (cssHeight * ratio) / MAX_PIXELS;
          if (over > 1) ratio /= Math.sqrt(over);
          const fits = Math.min(1, maxSide / Math.max(1, cssWidth * ratio),
                                   maxSide / Math.max(1, cssHeight * ratio));
          if (fits < 1) ratio *= fits;
          /* Pod dvojnásobné prevzorkovanie sa pri zastavenom snímku nejde.
             Na hustom displeji bol dovtedy jediný ústupok skok rovno na
             natívne rozlíšenie, kde už neprevzorkováva nič: vyhladzovanie
             kontextu do vlastnej textúry nesiaha, takže na zvislej hrane
             stĺpa ostali schody. To je prvá vec, ktorú na obrázku vidno, a
             nestojí za pár ušetrených milisekúnd — zastavený snímok sa kreslí
             raz, keď už používateľ model pustil. Klesá sa len vtedy, keď by
             väčší buffer neprešiel cez ovládač. */
          if (!motionDetail) {
            const room = Math.min(maxSide / cssWidth, maxSide / cssHeight);
            ratio = Math.min(Math.max(ratio, dpr * 2), room);
          }
          /* Keď niektorý strop násobok zrazí, zaokrúhli sa späť nadol na celé
             fyzické pixely — filter nižšie počíta so štvorcovými blokmi. */
          if (!motionDetail) ratio = dpr * Math.max(1, Math.floor(ratio / dpr + 1e-6));
          /* Zastavený snímok: plátno má presne toľko pixelov, koľko ich má
             displej, takže ho prehliadač už nijako nepreberá — scéna sa kreslí
             do textúry `ratio/dpr`-krát väčšej a zmenšuje ju náš vlastný
             priechod. Počas otáčania sa kreslí rovno na plátno v zníženom
             rozlíšení ako doteraz: obraz je vtedy aj tak rozmazaný zámerne a
             priechod navyše by len ubral snímky (na tom istom ťahu 50 → 67 ms
             na snímok). */
          const width = Math.max(1, Math.round(cssWidth * (motionDetail ? ratio : dpr)));
          const height = Math.max(1, Math.round(cssHeight * (motionDetail ? ratio : dpr)));
          if (surface.width !== width || surface.height !== height) { surface.width = width; surface.height = height; }
          const fboW = Math.max(1, Math.round(cssWidth * ratio));
          const fboH = Math.max(1, Math.round(cssHeight * ratio));
          if (!motionDetail && (depthPainter.fboW !== fboW || depthPainter.fboH !== fboH)) {
            gl.bindTexture(gl.TEXTURE_2D, depthPainter.fboTex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fboW, fboH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            /* 24-bitová hĺbka, nie 16. Šestnásť bitov nestačí ani hlavnému
               buffru — plechy hrubé pol milimetra sa v nich bijú — a vlastný
               cieľ by na tom bol rovnako. `DEPTH_STENCIL` je jediný spôsob,
               ako si v tejto verzii WebGL vypýtať 24 bitov. */
            gl.bindRenderbuffer(gl.RENDERBUFFER, depthPainter.fboDepth);
            gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_STENCIL, fboW, fboH);
            gl.bindFramebuffer(gl.FRAMEBUFFER, depthPainter.fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, depthPainter.fboTex, 0);
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, depthPainter.fboDepth);
            const ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.bindTexture(gl.TEXTURE_2D, null);
            gl.bindRenderbuffer(gl.RENDERBUFFER, null);
            /* Keby ovládač taký cieľ odmietol, kreslíme rovno na plátno ako
               predtým — radšej tvrdšia hrana než prázdna scéna. */
            depthPainter.offscreen = ready;
            depthPainter.fboW = ready ? fboW : 0;
            depthPainter.fboH = ready ? fboH : 0;
          }
          /* Násobok sa počíta voči fyzickým pixelom, takže hustý displej ho
             nepotrebuje taký vysoký: na telefóne s dpr 3 by štvornásobok
             znamenal 12× nad CSS pixelmi a textúru cez 50 MB, pričom na
             výsledný CSS pixel pripadá pri dvojnásobku rovnako veľa vzoriek
             ako na počítači pri štvornásobku. Keď z toho vyjde jedna k jednej,
             priechod navyše netreba vôbec. */
          const offscreen = !motionDetail && fboW > width
            && depthPainter.offscreen && depthPainter.fboW === fboW;
          /* Plátno má odteraz vždy veľkosť displeja, takže samo o sebe nepovie,
             v akom rozlíšení sa scéna naozaj kreslila — a kontrola otáčania sa
             na jeho veľkosť spoliehala. Skutočný rozmer je preto vidieť tu. */
          const drawnSize = offscreen ? fboW + 'x' + fboH : width + 'x' + height;
          /* Zapisuje sa len pri zmene. Počas ťahania ide o zápis do DOM ku
             každému snímku a tam sa nemá čo míňať. */
          if (depthPainter.drawnSize !== drawnSize) {
            depthPainter.drawnSize = drawnSize;
            surface.dataset.spRender = drawnSize;
          }
          const drawW = offscreen ? fboW : width;
          const drawH = offscreen ? fboH : height;
          if (depthPainter.cssWidth !== cssWidth || depthPainter.cssHeight !== cssHeight) {
            surface.style.width = cssWidth + 'px';
            surface.style.height = cssHeight + 'px';
            depthPainter.cssWidth = cssWidth;
            depthPainter.cssHeight = cssHeight;
          }
          surface.hidden = false;
          /* Tá istá farba sa v scéne opakuje na stovkách plôch a rozoberala sa
             z reťazca pri každej z nich, ku každému snímku. Tabuľka žije jeden
             snímok, takže sa nemá ako rozísť so `state`. */
          const colours = new Map();
          const rgba = (fill) => {
            const hit = colours.get(fill);
            if (hit) return hit;
            let text = fill;
            if (text.startsWith('url(')) text = state.frameColor.hex;
            let value;
            if (text[0] === '#') { const n = parseInt(text.slice(1), 16); value = [(n >> 16 & 255)/255, (n >> 8 & 255)/255, (n & 255)/255, 1]; }
            else { const m = text.match(/[\d.]+/g) || [];
              value = [(+m[0] || 0)/255, (+m[1] || 0)/255, (+m[2] || 0)/255, m.length > 3 ? +m[3] : 1]; }
            colours.set(fill, value);
            return value;
          };
          // Fit the depth interval to the actual assembly. The former 80:1
          // interval wasted precision on empty space and let opposite faces of
          // a 0.5 mm sheet compete, especially on 16-bit mobile depth buffers.
          // Include every submitted solid vertex, without changing visibility.
          let nearest = Infinity, furthest = 0;
          for (const f of faces) if (!f.bg) for (const p of f.p) {
            const w = Math.max(DIST * 0.45, DIST - p.d);
            nearest = Math.min(nearest, w); furthest = Math.max(furthest, w);
          }
          const near = Number.isFinite(nearest) ? nearest * 0.98 : DIST * 0.45;
          const far = Math.max(near + 1, furthest * 1.02);
          /* Každý batch má vlastný GPU buffer, nie jeden zdieľaný. Dážď
             potrebuje prekresliť scénu desiatky ráz za sekundu a postaviť
             pritom celú konštrukciu odznova stojí na Koverte okolo 45 ms na
             snímok. Uložené buffery sa dajú prekresliť bez jediného prepočtu
             geometrie — to je celý rozdiel medzi plynulým dažďom a trhaním. */
          const slots = depthPainter.slots || (depthPainter.slots = {});
          const bindStage = () => {
            gl.useProgram(program);
            gl.enableVertexAttribArray(position); gl.enableVertexAttribArray(color);
            gl.enableVertexAttribArray(pattern); gl.enableVertexAttribArray(texUV);
          };
          const pointers = () => {
            gl.vertexAttribPointer(position, 4, gl.FLOAT, false, 44, 0);
            gl.vertexAttribPointer(color, 4, gl.FLOAT, false, 44, 16);
            gl.vertexAttribPointer(pattern, 1, gl.FLOAT, false, 44, 32);
            gl.vertexAttribPointer(texUV, 2, gl.FLOAT, false, 44, 36);
          };
          /* Vrcholy sa skladali do bežného poľa cez `push` a z neho sa ku
             každému snímku vyrábalo nové `Float32Array` — pri tejto scéne
             takmer dvestotisíc čísel na snímok, ktoré vzápätí zahodil zberač
             pamäte. Pole teraz patrí slotu, prežije snímok a rastie len keď
             je scéna väčšia než doteraz. */
          const UV = [[0,0],[1,0],[1,1],[0,1]];
          const upload = (name, items) => {
            const slot = slots[name] || (slots[name] = { buffer: gl.createBuffer(), count: 0, data: null });
            let corners = 0;
            for (const f of items) if (f.p.length > 2) corners += (f.p.length - 2) * 3;
            const floats = corners * 11;
            if (!slot.data || slot.data.length < floats) slot.data = new Float32Array(Math.ceil(floats * 1.25) + 1024);
            const data = slot.data;
            let at = 0;
            for (const f of items) {
              const tint = rgba(f.fill);
              const mesh = f.decal ? 2 : String(f.sourceFill).startsWith('url(') ? 1 : 0;
              const flat = f.bg;
              const vertex = (p, index) => {
                const t = f.vertexFills ? rgba(f.vertexFills[index]) : tint;
                const w = Math.max(DIST * 0.45, DIST - p.d);
                const uv = UV[index] || UV[0];
                data[at] = ((p.x * scale + ox) / VW * 2 - 1) * w;
                data[at + 1] = (1 - (p.y * scale + oy) / VH * 2) * w;
                data[at + 2] = flat ? 0 : (far + near)/(far - near)*w - 2*far*near/(far-near);
                data[at + 3] = w;
                data[at + 4] = t[0]; data[at + 5] = t[1]; data[at + 6] = t[2]; data[at + 7] = t[3];
                data[at + 8] = mesh;
                data[at + 9] = uv[0]; data[at + 10] = uv[1];
                at += 11;
              };
              for (let i = 1; i < f.p.length - 1; i++) { vertex(f.p[0], 0); vertex(f.p[i], i); vertex(f.p[i+1], i+1); }
            }
            slot.count = at / 11;
            if (slot.count) {
              gl.bindBuffer(gl.ARRAY_BUFFER, slot.buffer);
              gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, at), gl.DYNAMIC_DRAW);
            }
            return slot;
          };
          const drawSlot = (slot, transparent) => {
            if (!slot || !slot.count) return;
            gl.bindBuffer(gl.ARRAY_BUFFER, slot.buffer); pointers();
            gl.depthMask(!transparent);
            if (transparent) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
            else gl.disable(gl.BLEND);
            gl.drawArrays(gl.TRIANGLES, 0, slot.count);
          };
          // Ground and its coplanar decorative overlays remain a background.
          const background = faces.filter(f => f.bg);
          const solid = [], transparent = [];
          for (const face of faces) if (!face.bg) (rgba(face.fill)[3] < 1 ? transparent : solid).push(face);
          transparent.sort((a,b) => a.depthAvg - b.depthAvg || a.order - b.order);
          upload('background', background); upload('solid', solid); upload('transparent', transparent);
          const paint = () => {
            if (offscreen) gl.bindFramebuffer(gl.FRAMEBUFFER, depthPainter.fbo);
            gl.viewport(0, 0, drawW, drawH);
            bindStage();
            gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
            gl.disable(gl.DEPTH_TEST); drawSlot(slots.background, true); gl.enable(gl.DEPTH_TEST);
            drawSlot(slots.solid, false);
            // Scenery uses the exact projection and depth interval of the canopy.
            // Render before transparent infills, then restore every original binding.
            if (sceneLife) {
              sceneLife.draw(gl, { ...camera, near, far });
              sceneLife.draw(gl, { ...camera, near, far }, true);
              bindStage();
            }
            drawSlot(slots.transparent, true); gl.depthMask(true);
            if (!offscreen) return;
            /* Zmenšenie do plátna. Odbery sedia v stredoch kvadrantov, takže
               pri dvoj- aj trojnásobku pokryjú celú plochu pixela. */
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, surface.width, surface.height);
            gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.disable(gl.BLEND);
            gl.useProgram(depthPainter.rprog);
            gl.bindBuffer(gl.ARRAY_BUFFER, depthPainter.quad);
            gl.enableVertexAttribArray(depthPainter.rcorner);
            gl.vertexAttribPointer(depthPainter.rcorner, 2, gl.FLOAT, false, 0, 0);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, depthPainter.fboTex);
            gl.uniform1i(depthPainter.rsrc, 0);
            const q = drawW / Math.max(1, surface.width);
            gl.uniform2f(depthPainter.rstep, q > 1 ? q / 4 / drawW : 0, q > 1 ? q / 4 / drawH : 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.disableVertexAttribArray(depthPainter.rcorner);
            /* Scéna očakáva na jednotke 0 obtlačok. Keby tu ostala visieť
               cieľová textúra, ďalší snímok by do nej kreslil a súčasne z nej
               čítal — a nenakreslil by nič. */
            gl.bindTexture(gl.TEXTURE_2D, depthPainter.decal || null);
            gl.depthMask(true);
          };
          depthPainter.replay = paint;
          paint();
          /* Koľkokrát je scéna nakreslená nad rozlíšenie plátna. Zvonku sa to
             inak nedá zistiť a je to presne to číslo, ktoré rozhoduje o tom,
             či zvislá hrana vyjde hladká alebo schodovitá. */
          canvas.dataset.superSample = (depthPainter.fboW / Math.max(1, surface.width)).toFixed(2);
          canvas.dataset.renderer = 'webgl-depth';
          canvas.dataset.faceCount = String(solid.length + transparent.length);
          /* Dva údaje pre kontroly, nie pre diváka: z akých materiálov je
             záber zložený a či nejaká plocha vyšla nezmyselne. Ten druhý
             prejde každý vrchol každej plochy — pri troch tisícoch plôch to
             bola pätina času, ktorý ostal na snímok počas otáčania, a to
             kvôli číslu, ktoré sa nikdy nečíta počas ťahania. Kontroly ho
             čítajú zo zastaveného záberu, a ten sa dokreslí hneď po pustení,
             takže tam ostáva presne taký, aký bol. */
          if (!motionDetail) {
            window.SP_TEST.renderMaterials = [...new Set(faces.map(f => f.sourceFill))];
            canvas.dataset.invalidFaceCount = String(faces.filter(f => f.w.length < 3 || f.w.some(p => p.some(v => !Number.isFinite(v)))).length);
          }
          return true;
        };

        const drawStage = () => {
          const drawStart = (window.performance && performance.now) ? performance.now() : 0;
          const moving = motionDetail;
          try { return drawStageInner(); }
          finally {
            if (drawStart) {
              const elapsed = performance.now() - drawStart;
              (moving ? noteFrame : noteStill)(elapsed);
              /* The browser QA records renderer work rather than gaps caused
                 by Playwright delivering pointer events over CDP. This array
                 exists only when the test explicitly creates it. */
              if (moving && window.SP_TEST && Array.isArray(window.SP_TEST.motionFrames)) {
                window.SP_TEST.motionFrames.push({
                  ms: elapsed,
                  cache: canvas.dataset.geometryCache || null
                });
              }
            }
          }
        };
        const drawStageInner = () => {
          lastKvAccessoryGeometry = null;
          canvas.dataset.panelSeamCount = '0';
          const L = lengthMM(), W = widthMM(), H = state.height;
          const frame = state.frameColor.hex, louv = state.louverColor.hex;
          const sideHex = (state.sideColor && state.sideColor.hex) || frame;
          [frame, louv, sideHex].forEach((t) => { if (t) lakoveTony.add(String(t)); });
          const post = state.model.indexOf('240') === 0 || String(state.model).indexOf('240') > -1 ? 150 : 120;
          /* Výška obvodového profilu. Soltec ju má v kľúči modelu (170 alebo
             240), oceľová Koverta ju má v cenníku ako prievlak — na fotkách
             realizácií je atika zreteľne hlbšia než hliníkový Soltec, takže si
             ju model smie povedať sám. */
          const beam = Number(model().beam) || (String(state.model).indexOf('240') > -1 ? 240 : 170);
          const walls = placementWalls();
          const panelRoof = model().roof === 'panel';
          /* Koľko radov dosiek celá zostava vyžiada. Jedna stena smrekovca je
             tridsať radov a plný profil za to stojí. Šestnásť posuvných krídel
             cez deväť metrov je päťsto radov, tri tisíce plôch a maliarske
             triedenie na nich ide kvadraticky — jeden ťah posuvníkom trval
             sekundy. Vtedy dosky prídu o profil, ale celá stena naraz. */
          (() => {
            const rows = Math.max(1, Math.round(state.height / COURSE));
            const priecne = Math.max(1, postXs().length - 1);
            let radov = 0;
            ['rear', 'front', 'left', 'right'].forEach((side) => {
              const kind = state.sides[side];
              if (kind !== 'h50l' && kind !== 'fw25') return;
              const poli = (side === 'rear' || side === 'front') ? priecne : 1;
              radov += rows * poli * (kind === 'h50l' ? sideLeaves(kind, sideSpan(side)) : 1);
            });
            cladLevel = radov <= 110 ? 2 : radov <= 300 ? 1 : 0;
            cladStride = radov > 700 ? 2 : 1;
          })();
          /* Kým divák sám neotočil model, drž otváraciu výšku podľa strechy —
             aj keď sa typ strechy zmení výberom iného modelu. */
          const roofKind = panelRoof ? 'panel' : 'louver';
          if (!viewTouched && roofKind !== lastRoofKind) view.el = FRONT_EL();
          lastRoofKind = roofKind;
          /* Kým sa zákazník modelu nedotkol, drží sa otvárací pohľad toho
             výrobku, ktorý je na scéne. */
          if (!viewTouched) {
            const vf = VIEWS_FOR().front;
            if (Math.abs(view.az - vf.az) > 1e-6) { view.az = vf.az; view.el = vf.el; }
          }
          const meshPatternId = `sp-mesh-${String(state.model).replace(/[^a-z0-9]/gi, '-').toLowerCase()}`;
          /* Box má vždy farbu konštrukcie, ako na realizáciách Soltec
             (pokyn majiteľa, 23. 12. 2026). */
          const boxFillColor = () => ({ hex: state.frameColor.hex });
          /* The fall each model is built to. F170 and F240 are both specified at
             2 % in the current 2026 canopy material. Their P1/P5/P3 water exits
             sit along one long side, so the integrated F plane drains across the
             width. SL keeps its established, visibly sloping long-axis logic. */
          /* Nula je platný spád — prístrešok Koverta má rovinu vpredu aj vzadu
             v rovnakej výške. `|| 2` by ju ticho prepísal na dve percentá, tak
             sa nula musí prepustiť. Soltec pole nemá, tam ostávajú 2 %. */
          const fallRaw = Number(model().fallPct);
          const fallPct = Number.isFinite(fallRaw) ? fallRaw : 2;
          const integratedFall = panelRoof && /^F(?:170|240)$/i.test(String(state.model));
          const fall = Math.round((integratedFall ? W : L) * (fallPct / 100));
          /* F keeps one horizontal frame/post datum. SL has a visibly sloping
             structural line and retains the existing different-height posts. */
          /* Priznaný spád. Soltec ho pozná len z poznámky k streche, kde ho
             katalóg pomenúva. Koverta má pultovú strechu vždy — na fotkách
             realizácií rám viditeľne klesá od domu k odkvapu — takže si to
             model povie rovno a nespolieha sa na text. */
          const fallShown = model().fallShown === true || /priznan/i.test(model().roofNote || '');
          /* Spodok rámu nad daným miestom dĺžky. Stĺpy to isté počítajú ako
             „lift“, výplne stien sa o to doteraz neopierali a na priznanom
             spáde im nad hlavou ostávala škára až do výšky spádu. */
          const headZ = (x) => H + (fallShown && panelRoof
            ? Math.round(fall * (1 - Math.min(1, Math.max(0, x / Math.max(1, L))))) : 0);

          /* Reálna scéna: kamera sa nesmie dostať za dom ani pod zem.
             Pri dome sa obieha len predná polovica — ako keď človek chodí
             po dvore okolo prístrešku; za stenou domu nič nie je. Uhol sa
             zastaví plynulo na hranici, nie skokom. */
          if (prostredie.nastavene !== 'studio') {
            /* Pod strechu sa dá pozrieť aj v reálnej scéne: kamera smie
               klesnúť tak nízko ako v štúdiu. Keď oko prejde pod zem, zem
               aj kulisy sa nekreslia (pozri kresliPodklad pri paint3D),
               takže je vidieť spodok strechy, nie rub trávnika. */
            if (view.el < EL_FLOOR()) view.el = EL_FLOOR();
            if (prostredie.nastavene === 'dom') {
              const dosah = Math.max(L, W, H) * 2.9 * Math.cos(view.el);
              const minCa = Math.max(-0.95, Math.min(0.6, (1800 - W / 2) / Math.max(1, dosah)));
              const hranica = Math.acos(minCa);
              const a = Math.atan2(Math.sin(view.az), Math.cos(view.az));
              if (Math.abs(a) > hranica) view.az = Math.sign(a) * hranica;
            }
          }
          const ca = Math.cos(view.az), sa = Math.sin(view.az);
          const ce = Math.cos(view.el), se = Math.sin(view.el);

          /* Perspective: near faces grow a little, far ones shrink. Without it
             the structure reads as a technical drawing rather than a product. */
          /* A 5.2 lens is so long the projection is all but isometric, and
             that is what made the stage read as a drawing rather than a
             photograph: parallel posts, a ground plane that never recedes. At
             2.9 the verticals converge and the paving runs away under the
             structure, without the bowing a genuinely wide lens would give. */
          const DIST = Math.max(L, W, H) * 2.9;
          const cam = (x, y, z) => {
            const cx = x - L / 2, cy = y - W / 2, cz = z - H / 2;
            const rx = cx * ca + cy * sa;
            const ry = -cx * sa + cy * ca;
            const up = cz * ce - ry * se;
            const depth = cz * se + ry * ce;
            const k = DIST / Math.max(DIST * 0.45, DIST - depth);
            return { x: rx * k, y: -up * k, d: depth };
          };

          /* Lighting rig, fixed in world space so it behaves like daylight
             while the camera orbits. Key from above and in front, fill from the
             right, and a bounce off the ground that keeps the white soffit
             bright when the model is viewed from underneath. */
          const unit = (v) => { const m = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / m, v[1] / m, v[2] / m]; };
          const KEY = unit([-0.25, 0.62, 0.74]);
          const FILL = unit([0.86, -0.10, 0.50]);
          /* Ambient at half strength lit every face to nearly the same tone,
             so the aluminium read as a flat silhouette. Taking some of it back
             and putting it into the key opens the gap between a face turned to
             the sun and one turned away, which is what makes the section look
             like metal with a form rather than a cut-out. */
          const overcast = Boolean(sceneLife && sceneLife.state.weather !== 'sun');
          const AMB = overcast ? .51 : .36, KEY_I = overcast ? .22 : .56, FILL_I = overcast ? .19 : .22, BOUNCE_I = overcast ? .29 : .34, SKY_I = .13;
          /* Rozklad farby na zložky je čistý výpočet z reťazca, tak sa robí
             raz za snímok a nie raz za plochu. Cena za jednu plochu bola tri
             takéto rozklady: nasvietenie si vypýta základnú farbu, opar
             nasvietenú a obrys z nej ešte tmavší odtieň — a každý si ju znovu
             rozobral regulárnym výrazom, čo je aj práca navyše, aj odpad pre
             zberač pamäti. Reťazce sa pritom opakujú: všetky vrchné plochy
             lamiel majú jednu farbu aj jednu normálu, takže z tabuľky
             odpovedá takmer každé volanie. Tabuľka žije jeden snímok, tak sa
             nemá ako rozísť so scénou, a volajúci z nej len čítajú. */
          const rgbParsed = new Map();
          /* Nasvietené farby jedného snímku: kľúč je farba + normála + materiál. */
          const litCache = new Map();
          const toRGB = (c) => {
            const hit = rgbParsed.get(c);
            if (hit) return hit;
            let value;
            if (c.charAt(0) === '#') { const n = parseInt(c.slice(1), 16); value = [(n >> 16) & 255, (n >> 8) & 255, n & 255, null]; }
            else { const m = c.match(/[\d.]+/g) || [];
              value = [+m[0] || 0, +m[1] || 0, +m[2] || 0, m.length > 3 ? +m[3] : null]; }
            rgbParsed.set(c, value);
            return value;
          };
          const darken = (c, k) => {
            const v = toRGB(c);
            const s = v.slice(0, 3).map((x) => Math.round(x * k)).join(',');
            return v[3] == null ? 'rgb(' + s + ')' : 'rgba(' + s + ',' + v[3] + ')';
          };
          /* Powder-coated aluminium is not chalk: the faces that happen to sit
             near the mirror angle throw a sheen, and that highlight travelling
             across the section as the model turns is most of what tells the eye
             it is looking at metal rather than at a drawing. Half-vector
             between the key and the camera, raised to a wide-ish power so the
             catch is broad and soft rather than a hot spot, and added rather
             than multiplied so it lifts a dark colour as much as a light one. */
          let HALF = KEY;                       // set once the camera is known, just below
          /* Broad and gentle. A tight, strong highlight banded badly across a
             lofted body, where dozens of small facets step through the mirror
             angle one after another and each one flashed. */
          const SPEC_I = 0.16, SPEC_P = 7;
          /* Chladný odlesk kovu. Pozink neodráža slnko do biela ako náter —
             odraz má do modra, lebo v ňom je obloha. Preto sa odlesk pridáva
             po kanáloch, nie ako šedá. */
          const ZINC_SPEC = [0.93, 0.985, 1.07];
          /* Ambient occlusion. Every face is otherwise lit as though it stood
             alone under an open sky, which is why the underside reads as one
             even tone and the posts look stuck onto the paving instead of
             standing on it. Nothing needs tracing here: the only two occluders
             in this scene are the roof rectangle overhead and the ground, and
             both are known, so the sky term can simply be taken back where
             they block it. Faces keep at least 58 % of their light, so no
             corner ever turns into a hole. */
          const AO_FOOT = 380;    // how high up a member still feels the paving
          const aoAt = (c, n) => {
            /* How much of the sky the deck takes away, from where this face
               sits. Straight out at the eaves half the sky is still open, and
               it closes over as you go in: at a point one clear height inside
               the edge the deck covers about half of what is left, which is
               what depth/(depth+height) says. No rays, just the one rectangle
               that is actually overhead. */
            let k = 1;
            const below = H - c[2];
            if (below > 1) {
              const depth = Math.min(c[0], L - c[0], c[1], W - c[1]);
              if (depth > 0) {
                const cover = depth / (depth + below);
                /* A face turned up into the deck loses the most; one turned
                   down is lit by bounce off the paving, which the deck does
                   not block, so it loses least. */
                k -= 0.46 * cover * (0.34 + 0.66 * Math.max(0, n[2]));
              }
            }
            /* Contact with the paving, which closes off the lower hemisphere. */
            if (c[2] < AO_FOOT) k -= 0.15 * (1 - c[2] / AO_FOOT);
            return k < 0.52 ? 0.52 : k;
          };
          const litFill = (c, n, material, ao) => {
            const base = toRGB(c);
            const kd = Math.max(0, n[0] * KEY[0] + n[1] * KEY[1] + n[2] * KEY[2]);
            const fd = Math.max(0, n[0] * FILL[0] + n[1] * FILL[1] + n[2] * FILL[2]);
            const satin = material === 'zinc';
            /* Kov sa netieňuje ako náter. Rozdiel medzi lícom otočeným ku
               svetlu a lícom odvráteným je u lesklého plechu oveľa väčší a
               šikmé plochy chytia oblohu — bez toho ostal pozink plochý
               svetlosivý obdĺžnik bez tvaru. Ambient ide dole, kľúč a obloha
               hore, takže sa stojina, pásnica a žliabok C profilu zdola
               rozlíšia. */
            let l = satin
              ? AMB * 0.80 + KEY_I * 1.45 * kd + FILL_I * 0.9 * fd
                + BOUNCE_I * 0.85 * Math.max(0, -n[2]) + SKY_I * 2.4 * Math.max(0, n[2])
              : AMB + KEY_I * kd + FILL_I * fd + BOUNCE_I * Math.max(0, -n[2]) + SKY_I * Math.max(0, n[2]);
            if (ao !== undefined) l *= ao;
            const hn = Math.max(0, n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2]);
            const spec = kd > 0 ? (satin ? 0.30 : SPEC_I) * Math.pow(hn, satin ? 16 : SPEC_P) * 255 : 0;
            /* Pri šmyku pohľadu pozdĺž plechu sa odraz zosilní — to je ten
               kovový lesk, ktorý beží po profile, keď sa model otáča. */
            const graze = satin
              ? Math.pow(1 - Math.min(1, Math.abs(n[0] * VIEWDIR[0] + n[1] * VIEWDIR[1] + n[2] * VIEWDIR[2])), 4) * 26
              : 0;
            const v = base.slice(0, 3).map((x, i) => Math.max(0, Math.min(255,
              Math.round(x * l + (spec + graze) * (satin ? ZINC_SPEC[i] : 1)))));
            return base[3] == null
              ? 'rgb(' + v[0] + ',' + v[1] + ',' + v[2] + ')'
              : 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + base[3] + ')';
          };
          const faceNormal = (q) => unit([
            (q[1][1] - q[0][1]) * (q[2][2] - q[0][2]) - (q[1][2] - q[0][2]) * (q[2][1] - q[0][1]),
            (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]),
            (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0])
          ]);

          // direction toward the camera, in world space
          const VIEWDIR = [-sa * ce, ca * ce, se];
          HALF = unit([KEY[0] + VIEWDIR[0], KEY[1] + VIEWDIR[1], KEY[2] + VIEWDIR[2]]);
          const facing = (n) => n[0] * VIEWDIR[0] + n[1] * VIEWDIR[1] + n[2] * VIEWDIR[2];
          /* The camera orbits the middle of the structure, so being above that
             is not the same as being above the roof - which sits (H + beam) / 2
             higher. Compare against the roof plane itself. */
          const fromAbove = se * DIST > (H + beam) / 2;
          /* Presnejšia otázka než „pozerám sa zhora": je oko nad rovinou
             strechy? Ak áno, na nič pod ňou sa nedá pozrieť — každý lúč k
             takému bodu ide zhora nadol a strecha mu stojí v ceste. Diely pod
             strechou sa vtedy nemusia kresliť vôbec, a to je jediné, čo
             spoľahlivo zabráni tomu, aby im na spoji, kde maliarske triedenie
             rozdelí veľkú plochu strechy, vykukol pixel. Hranica je presná,
             takže sa nič nestratí ani o stupeň nižšie. */
          const nadStrechou = (H / 2 + se * DIST) >= H + beam;

          // Parts still set a semantic layer while they are generated, but
          // visibility is resolved from the real polygon planes below. Layer
          // and legacy bias values never participate in depth ordering.
          let layer = 0;
          const ROOF_LAYER = 1e7;
          const UNDER_SIDE = 1e5;   // frame and beams, in front of the skin from below
          const ON_SKIN = 5e4;      // joints and ribbing, just on top of the skin
          /* Hlava skrutky leží na plechu, takže musí byť pred ním. Kým mala
             to isté poradie ako plech, rozhodoval medzi nimi hĺbkový test
             náhodne a zo skrutiek na streche ostali kúsky. */
          const HEAD_ON_SKIN = 6e4;

          const faces = [];
          /* Vzdušná perspektíva. Dva rovnaké stĺpy, jeden o päť metrov ďalej,
             vychádzali presne rovnakým tónom — a práve to robí z vykreslenia
             výkres. Skutočný vzduch dá medzi oko a všetko vzdialenejšie kúsok
             pozadia. Držané nízko: je to hĺbka, nie hmla. */
          const HAZE_R = Math.max(L, W, H) * 0.62;
          const HAZE_I = 0.11;
          const HAZE_TO = [246, 245, 243];
          const haze = (c, d, material) => {
            /* Fascia is one continuous folded sheet. Full haze on only its
               distant side looked like a separate chalky panel. */
            const strength = material === 'fascia' ? 0.035 : HAZE_I;
            const t = Math.max(0, Math.min(1, -d / HAZE_R)) * strength;
            if (t < 0.002) return c;
            const v = toRGB(c);
            const s = v.slice(0, 3).map((x, i) => Math.round(x + (HAZE_TO[i] - x) * t)).join(',');
            return v[3] == null ? 'rgb(' + s + ')' : 'rgba(' + s + ',' + v[3] + ')';
          };
          /* Svetové súradnice sa pri otáčaní kamery nemenia. Pôvodne ich
             Soltec napriek tomu skladal znova v každom motion frame: stovky
             lamiel, rámov, výplní a spojov prešli celou JS cestou ešte pred
             projekciou. Koverta už rovnakú raw cache používala. Kľúč obsahuje
             celý produktový stav aj jediné pohľadové vetvy, ktoré rozhodujú,
             ktoré pomocné plochy sa vytvoria; samotná projekcia, culling,
             svetlo a hĺbka sa naďalej prepočítajú pre každý nový pohľad.
             Počas zmeny produktu/lamiel teda cache bezpečne minie, pri čistom
             orbite sa iba prehrá tá istá fyzická geometria. */
          /* Soltec's world geometry does not depend on the camera quadrant.
             Its old semantic layer nudges stay within the same model/background
             class and WebGL resolves visibility from real depth. Keeping yaw
             signs in the key caused two full rebuilds during an ordinary orbit
             and those isolated stalls still occupied p95. Koverta retains its
             established view bands because its trapezoid skin details select
             the upper or lower physical face at the roof-plane crossing. */
          /* Koľko milimetrov stavby pripadne na jeden pixel obrazovky.

             Presné číslo vyjde až z mierky, ktorá sa počíta o kus nižšie —
             tu stačí odhad, lebo záber je vždy nastavený tak, aby stavba
             vyplnila plátno. Rozhoduje sa podľa neho, či má zmysel kresliť
             drobnosti: skrutka má hlavu osemnásť milimetrov a pri bežnom
             zábere z nej vyjdú dva pixely. Tie dva pixely nie sú skrutka —
             je to zrno, ktoré na tmavom ráme vyzerá ako špina. Skutočný
             model ju má, a pri priblížení ju aj ukážeme; kým je menšia než
             obraz unesie, do záberu nepatrí.

             Stupne sú tri a hrubé naschvál: geometria sa prestavia len pri
             prechode medzi nimi, nie pri každom otočení kolieska. */
          const hustotaPlatna = Math.max(1, Math.min(3, (window.devicePixelRatio || 1)));
          const mmNaPixel = Math.max(L, W, H) * 1.15
            / Math.max(120, (canvas.clientWidth || 900) * hustotaPlatna * manualZoom);
          const stupenDetailu = mmNaPixel <= 4.5 ? 2 : mmNaPixel <= 7.5 ? 1 : 0;
          /* Prah drobností. Z 5 972 tmavých plôch modelu je 4 724 menších než
             tridsať milimetrov — kotviace platne, pätky, príruby a zvary
             vymodelované na milimeter. Pri bežnom zábere pripadá na pixel
             deväť milimetrov, takže z takej plochy nie je detail, ale jeden
             pixel o inom jase: nevidno ju, ale kreslí sa a stojí presne
             toľko ako každá iná. Diera, ktorá po nej ostane, je menšia než
             pixel a susedné plochy ju prekryjú.

             Prah je odstupňovaný po polovici oktávy, aby sa geometria
             neprestavovala pri každom otočení kolieska, a pri priblížení
             sa detail vráti sám. */
          const krokPrahu = Math.pow(2, Math.round(Math.log2(Math.max(0.05, mmNaPixel)) * 2) / 2);
          const prahDrobnosti = krokPrahu * 1.6;

          const geometryViewKey = model().kvGeom
            ? [se > 0.01, fromAbove, Math.sign(VIEWDIR[0]), Math.sign(VIEWDIR[1])]
            : [];
          const geometryKey = JSON.stringify(state, (k, v) => {
            /* Doplnky mimo kresby (stĺp či dvere navyše, ovládanie) model nemenia. */
            if (k === 'extrasOpen' || k === 'extrasQty') return undefined;
            if (k === 'extras' && v) return Object.keys(v).filter((id) => /^kv-/.test(id));
            return v;
          }) + '|'
            + [overcast, stupenDetailu, krokPrahu].concat(geometryViewKey).join(',');
          if (!(cachedGeometry && cachedGeometry.key === geometryKey) && geometryPamat.has(geometryKey)) {
            cachedGeometry = geometryPamat.get(geometryKey);
            geometryPamat.delete(geometryKey); geometryPamat.set(geometryKey, cachedGeometry);
          }
          const cacheHit = Boolean(cachedGeometry && cachedGeometry.key === geometryKey);
          canvas.dataset.geometryCache = cacheHit ? 'hit' : 'miss';
          const re3D = Boolean(pripravPainter3D());
          const rawFaces = [];
          const weatherSolids = [];
          let sceneryObstacles = [];
          const eye = [L / 2 + VIEWDIR[0] * DIST, W / 2 + VIEWDIR[1] * DIST, H / 2 + VIEWDIR[2] * DIST];
          const quad = (pts, fill, opts) => {
            const o = opts || {};
            const normal = o.normal || faceNormal(pts);
            /* Store the already resolved world normal as part of the raw face.
               Replaying the cache must still project and relight the face, but
               it need not rebuild a normal that cannot change with the camera. */
            if (!cacheHit) rawFaces.push({
              pts, fill, layer,
              opts: o.normal ? o : Object.assign({}, o, { normal })
            });
            if (layer > -3 * ROOF_LAYER + 1000 && !o.decal) weatherSolids.push(pts);

            /* ------------------------------------------------ skutočné 3D
               Grafická karta si premietne, zatieni aj zoradí sama — z normál
               a z hĺbky. Procesor tu preto nerobí nič z toho: ani projekciu,
               ani výpočet farby, ani odstraňovanie odvrátených stien. Vďaka
               tomu geometria vôbec nezávisí od kamery a pri otáčaní sa
               neprepočíta ani jedna plocha. To je celý rozdiel medzi
               sekaním a plynulým modelom. */
            if (re3D) {
              /* Ozdoby podkladu — nakreslené škáry dlažby a zosvetľovací
                 závoj — sú z čias, keď mal podklad jednu plochú farbu.
                 Skutočné 3D si dlažbu kreslí samo, aj so škárou, tónom dosky
                 a útlmom do diaľky. Tieto prekryvy ležia s podkladom v jednej
                 rovine, takže by s ním súperili o hĺbku a pri horizonte sa
                 rozpadli na hranaté fľaky. Sú poznateľné podľa toho, že sa
                 kreslia nad horizontom a s vlastným poradím (`bias`);
                 samotná dlažba ho nemá. */
              if (o.aboveHorizon && o.bias) return;
              /* Drobnosť menšia než pixel sa nekreslí. Meria sa uhlopriečka
                 obalu plochy, takže tenká, ale dlhá hrana profilu ostáva —
                 tá je na obraze vidieť ako svetlá čiara a patrí tam. */
              if (!o.bg && prahDrobnosti > 0) {
                let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
                for (const q of pts) {
                  if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0];
                  if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
                  if (q[2] < z0) z0 = q[2]; if (q[2] > z1) z1 = q[2];
                }
                if (Math.hypot(x1 - x0, y1 - y0, z1 - z0) < prahDrobnosti) return;
              }
              /* Tieň strechy, tieň pri päte stĺpa a pruhy svetla medzi
                 lamelami boli namaľované na zem, lebo doterajší maliar nič
                 iné nevedel. Tu ich kreslí slnko: tieňová mapa ich má
                 v správnom smere, so správnym polotieňom a s tvarom, ktorý
                 sedí na konštrukciu. Ponechať aj tie namaľované by znamenalo
                 tieň dvakrát — a keďže ležia presne v rovine dlažby, súperili
                 by s ňou o hĺbku a v diaľke z nich ostal pás. */
              if (o.zemTien) return;
              faces.push({
                w: pts.map((point) => point.slice()),
                normal,
                sourceFill: fill,
                material: o.material || '',
                decal: o.decal || false,
                houseWall: o.houseWall === true,
                stenaSklo: o.stenaSklo === true,
                /* Ktoré plochy sú jednostranné, vie geometria — tá istá
                   informácia, ktorou doteraz orezávala odvrátené steny. */
                cull: Boolean(o.cull),
                /* Poradie, ktoré si geometria pýta. Doterajší maliar podľa
                   neho kreslil detail nad jeho susedom — lemovanie nad plech,
                   svetelný pás nad podhľad. Hĺbkový buffer o takom zámere nevie
                   a pri dvoch plochách na jednej rovine rozhodne náhodne, takže
                   trapéz začal prerážať cez lemovanie. Číslo ide na kartu a tam
                   sa premení na nepatrný náskok v hĺbke. */
                bias: Number(o.bias) || 0,
                bg: layer <= -3 * ROOF_LAYER + 1000,
                order: faces.length
              });
              return;
            }

            /* Dlažba patrí do rovnakej svetovej cache, no pri pohľade pod
               horizont sa nesmie premietnuť. Viditeľnosť sa vyhodnotí pri
               replayi jednej plochy; nesmie zneplatniť celý prístrešok. */
            if (o.aboveHorizon && se <= 0.01) return;
            // Perspective culling uses the eye relative to this face, not a
            // parallel direction at the scene origin (which popped roof faces).
            if (o.cull && normal.reduce((sum, n, i) => sum + n * (eye[i] - pts[0][i]), 0) <= 0) return;
            const pp = pts.map((v) => cam(v[0], v[1], v[2]));
            const depths = pp.map((point) => point.d);
            const depthAvg = depths.reduce((sum, value) => sum + value, 0) / depths.length;
            /* Nasvietenie závisí od farby, normály, materiálu, zatienenia a
               smeru pohľadu. Prvé štyri sa počas otáčania nemenia, piaty je
               jeden na snímok, a stovky plôch sa v tej kombinácii opakujú:
               všetky vrchné plochy lamiel majú jednu farbu aj jednu normálu.
               Kľúč farby, normály a materiálu sa skladá raz pri stavbe
               geometrie a drží sa pri ploche; zatienenie sa k nemu pridá až
               pri čítaní, zaokrúhlené na šesťdesiatštvrtiny, aby susedné
               plochy padli do toho istého riadku a tabuľka si prácu naozaj
               ušetrila. Žije jeden snímok, tak sa nemá ako rozísť s pohľadom. */
            let lit, ao = 1;
            if (o.raw) lit = fill;
            else {
              const centre = [0, 0, 0];
              for (const v of pts) { centre[0] += v[0]; centre[1] += v[1]; centre[2] += v[2]; }
              centre[0] /= pts.length; centre[1] /= pts.length; centre[2] /= pts.length;
              ao = Math.round(aoAt(centre, normal) * 64) / 64;
              if (o.__sk === undefined) o.__sk = fill + '|' + normal.join(',') + '|' + (o.material || '');
              const key = o.__sk + '|' + ao;
              let base = litCache.get(key);
              if (base === undefined) { base = litFill(fill, normal, o.material, ao); litCache.set(key, base); }
              lit = haze(base, depthAvg, o.material);
            }
            /* Jedna farba na plochu stačí na stĺp, nie na podhľad: je to jeden
               veľký panel, ktorého zatienenie ide od svetlého okraja po tmavý
               stred, a plochá výplň z neho robila sivú dosku. Kde sa zatienenie
               po ploche naozaj mení, nasvietia sa rohy zvlášť a rasterizér
               medzi nimi interpoluje; na malých dieloch sa nemení nič. */
            let vertexFills = null;
            if (!o.raw) {
              if (o.vertexNormals) {
                vertexFills = o.vertexNormals.map((n) => haze(litFill(fill, n, o.material, ao), depthAvg, o.material));
              } else {
                let lo = 1, hi = 0;
                for (const v of pts) { const a = aoAt(v, normal); if (a < lo) lo = a; if (a > hi) hi = a; }
                if (hi - lo > 0.02)
                  vertexFills = pts.map((v) => haze(litFill(fill, normal, o.material, aoAt(v, normal)), depthAvg, o.material));
              }
            }
            if(overcast && o.raw && layer<=-2*ROOF_LAYER+1000 && typeof fill==='string' && fill.startsWith('rgba(')) {
              const tint=toRGB(fill);
              if(tint[0]<80 && tint[1]<80 && tint[2]<80)lit='rgba('+tint.slice(0,3).join(',')+','+(tint[3]*.48)+')';
            }
            faces.push({
              w: pts.map((point) => point.slice()),
              p: pp,
              /* Normála a druh materiálu patria k ploche, nie k premietaniu.
                 Skutočný 3D vykresľovač si z nich počíta tieňovanie na
                 grafickej karte; doterajší maliar ich ignoruje. */
              normal,
              material: o.material || '',
              /* Domová stena štúdia — v reálnej scéne ju nahradí fasáda. */
              houseWall: o.houseWall === true,
              stenaSklo: o.stenaSklo === true,
              fill: lit, sourceFill: fill, decal: o.decal || false,
              vertexFills: vertexFills,
              edge: o.edge !== false,
              /* arris:false keeps the stroke but paints it in the face's own
                 colour, so members merge into one surface without a gap */
              edgeCol: o.edge === false ? null : (o.edgeHex || (o.arris === false ? lit : darken(lit, 0.72))),
              fit: o.fit !== false,
              /* Priesvitná plocha sa nesmie obťahovať: keď ju maliarske
                 triedenie rozdelí, obrysy susedných kusov sa na spoji sčítajú
                 a z hairline sa stane tmavá čiara. Namiesto obrysu jej
                 vypneme vyhladzovanie, takže kusy na seba sadnú presne. */
              seamless: o.seamless === true,
              /* Opt-in only for large Koverta sheet facets whose artificial
                 BSP fragment edges must not expose sub-pixel background. */
              sealSplits: o.sealSplits === true,
              /* Soltec uses explicit painter bias for deliberately adjacent or
                 coplanar detail faces. Koverta keeps its existing ordering
                 exactly unchanged. */
              sortBias: model().kvGeom ? 0 : (Number.isFinite(Number(o.bias)) ? Number(o.bias) : 0),
              depthAvg,
              /* Podklad — dlažba, jej škáry a vrhnutý tieň — leží celý v
                 rovine z = 0 pod konštrukciou a triedi sa zvlášť. V hustej
                 scéne totiž BSP naráža na strop hĺbky a tam sa vracia k
                 triedeniu podľa priemernej hĺbky; škára dlažby je pritom
                 obrovská plocha vycentrovaná pod modelom, takže jej priemer
                 vyjde bližšie než strecha a čiary dlažby sa prekreslili cez
                 ňu. Podklad sa preto vykreslí prvý a s modelom sa netriedi. */
              bg: layer <= -3 * ROOF_LAYER + 1000,
              order: faces.length
            });
          };

          /* A scalar centroid (or a hand-authored bias) cannot order two large
             polygons whose projected areas overlap. It is also the reason a
             rear H50 wall could suddenly cover a nearer post after a half turn.
             Build a small BSP from the actual world-space planes instead. Any
             face crossing a separator is split, then the tree is traversed from
             the camera's far side to its near side. This is view-independent
             painter logic: the same rule works above, below and through 360°.
          */
          const BSP_EPS = Math.max(L, W, H) * 1e-6;
          const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
          const planeFor = (face) => {
            /* A face plane is world-space geometry and does not depend on the
               camera. During one Soltec BSP build the same candidate is tested
               repeatedly, so cache its plane on the face. Koverta stays on the
               established path. */
            if (!model().kvGeom && face._spPlane) return face._spPlane;
            let n = faceNormal(face.w);
            // BSP clipping can leave the first three vertices collinear.
            // Such a fragment still has a plane: find a non-degenerate fan
            // triangle instead of falling back to centroid depth ordering.
            // Keep the established Soltec path unchanged.
            if (model().roofKit === 'koverta' && Math.hypot(...n) < 0.5) {
              for (let i = 2; i < face.w.length - 1; i++) {
                n = faceNormal([face.w[0], face.w[i], face.w[i + 1]]);
                if (Math.hypot(...n) >= 0.5) break;
              }
            }
            if (Math.hypot(n[0], n[1], n[2]) < 0.5) return null;
            const plane = { n, d: dot3(n, face.w[0]) };
            if (!model().kvGeom) face._spPlane = plane;
            return plane;
          };
          const sideOf = (point, plane) => dot3(point, plane.n) - plane.d;
          const faceSides = (face, plane) => {
            let front = false, back = false;
            for (const point of face.w) {
              const side = sideOf(point, plane);
              if (side > BSP_EPS) front = true;
              else if (side < -BSP_EPS) back = true;
              if (front && back) break;
            }
            return front && back ? 2 : front ? 1 : back ? -1 : 0;
          };
          const compactPolygon = (points) => {
            const out = [];
            points.forEach((point) => {
              const prev = out[out.length - 1];
              if (!prev || Math.hypot(point[0] - prev[0], point[1] - prev[1], point[2] - prev[2]) > BSP_EPS) out.push(point);
            });
            if (out.length > 2) {
              const a = out[0], b = out[out.length - 1];
              if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= BSP_EPS) out.pop();
            }
            return out;
          };
          const faceFragment = (face, world, fragmentOrder) => {
            const w = compactPolygon(world);
            if (w.length < 3) return null;
            const p = w.map((point) => cam(point[0], point[1], point[2]));
            const depths = p.map((point) => point.d);
            return Object.assign({}, face, {
              w,
              p,
              /* Preserve the untouched source polygon through recursive BSP
                 splits so a final fragment can distinguish a real product
                 perimeter from an artificial clipping edge. */
              sourceW: face.sourceW || face.w.map((point) => point.slice()),
              depthAvg: depths.reduce((sum, value) => sum + value, 0) / depths.length,
              order: face.order + fragmentOrder * 1e-5,
              // A split edge is artificial. Painting it in the face colour
              // prevents the BSP cut from becoming a visible seam.
              edgeCol: face.edge ? face.fill : null
            });
          };
          const splitFace = (face, plane) => {
            const front = [], back = [];
            const points = face.w;
            for (let i = 0; i < points.length; i += 1) {
              const a = points[i], b = points[(i + 1) % points.length];
              const da = sideOf(a, plane), db = sideOf(b, plane);
              if (da >= -BSP_EPS) front.push(a.slice());
              if (da <= BSP_EPS) back.push(a.slice());
              if ((da > BSP_EPS && db < -BSP_EPS) || (da < -BSP_EPS && db > BSP_EPS)) {
                const t = da / (da - db);
                const hit = [
                  a[0] + (b[0] - a[0]) * t,
                  a[1] + (b[1] - a[1]) * t,
                  a[2] + (b[2] - a[2]) * t
                ];
                front.push(hit.slice());
                back.push(hit.slice());
              }
            }
            return [faceFragment(face, front, 1), faceFragment(face, back, 2)];
          };
          const chooseSplitter = (list) => {
            if (list.length < 8) return 0;
            const picks = [0, Math.floor(list.length * 0.25), Math.floor(list.length * 0.5), Math.floor(list.length * 0.75), list.length - 1]
              .filter((value, index, values) => values.indexOf(value) === index);
            const stride = Math.max(1, Math.floor(list.length / 48));
            let best = picks[0], bestScore = Infinity;
            picks.forEach((candidate) => {
              const plane = planeFor(list[candidate]);
              if (!plane) return;
              let front = 0, back = 0, split = 0;
              for (let i = 0; i < list.length; i += stride) {
                const side = faceSides(list[i], plane);
                if (side === 2) split += 1;
                else if (side === 1) front += 1;
                else if (side === -1) back += 1;
              }
              const score = split * 12 + Math.abs(front - back);
              if (score < bestScore) { bestScore = score; best = candidate; }
            });
            return best;
          };
          /* Strop hĺbky stromu. Pod ním sa triedi podľa priemernej hĺbky a to
             pri veľkých plochách klame — na streche z toho vykukol pruh rámu.
             Prístrešok Koverta má cez tri tisíc plôch, tak potrebuje hlbší
             strom než Soltec. */
          /* Soltec počas ťahania kamery prekresľuje scénu v každom frame.
             Rekurzívne deliť posledných pár desiatok drobných, už lokálnych
             plôch nepridáva viditeľnú presnosť, ale pri lamelách spôsobovalo
             explóziu fragmentov a niekoľkosekundové záseky. Veľké prekrytia
             ďalej rieši BSP; malé listy sa stabilne zoradia podľa hĺbky a
             existujúceho Soltec detail biasu. Koverta si ponecháva plnú,
             hlbokú cestu potrebnú pre veľké plochy trapézu a rámu. */
          const BSP_MAX = model().kvGeom ? 320 : 28;
          const BSP_LEAF = model().kvGeom ? 0 : 18;
          const buildBsp = (list, depth) => {
            if (!list.length) return null;
            if (depth > BSP_MAX || list.length <= BSP_LEAF)
              return { leaf: list.slice().sort((a, b) => a.depthAvg - b.depthAvg || (a.sortBias || 0) - (b.sortBias || 0) || a.order - b.order) };
            const splitterIndex = chooseSplitter(list);
            const plane = planeFor(list[splitterIndex]);
            if (!plane) return { leaf: list.slice().sort((a, b) => a.depthAvg - b.depthAvg || (a.sortBias || 0) - (b.sortBias || 0) || a.order - b.order) };
            const coplanar = [], front = [], back = [];
            list.forEach((face) => {
              const side = faceSides(face, plane);
              if (side === 0) coplanar.push(face);
              else if (side === 1) front.push(face);
              else if (side === -1) back.push(face);
              else {
                const parts = splitFace(face, plane);
                if (parts[0]) front.push(parts[0]);
                if (parts[1]) back.push(parts[1]);
              }
            });
            coplanar.sort((a, b) => (a.sortBias || 0) - (b.sortBias || 0) || a.order - b.order);
            return { plane, coplanar, front: buildBsp(front, depth + 1), back: buildBsp(back, depth + 1) };
          };
          const cameraWorld = [L / 2 + VIEWDIR[0] * DIST, W / 2 + VIEWDIR[1] * DIST, H / 2 + VIEWDIR[2] * DIST];
          const bspPaintOrder = (list) => {
            const out = [];
            const visit = (node) => {
              if (!node) return;
              if (node.leaf) { out.push(...node.leaf); return; }
              const cameraFront = sideOf(cameraWorld, node.plane) >= 0;
              visit(cameraFront ? node.back : node.front);
              out.push(...node.coplanar);
              visit(cameraFront ? node.front : node.back);
            };
            visit(buildBsp(list, 0));
            return out;
          };
          /* the four upright faces of a post or a rail, which have to run
             into their neighbours without a line showing */
          const SHAFT = ['-y', '+y', '-x', '+x'];
          /* skip: face keys the caller knows are hidden by something else,
             e.g. the frame rail whose inside the roof deck sits against. */
          /* Like boxFaces, but the top runs from zA at ay to zB at by, so a
             member can follow the roof fall instead of stepping. */
          /* Like prism, but the fall runs along x - the direction a carport
             roof actually drops, towards the water exits. */
          const prismX = (ax, bx, ay, by, zA, zB, dz, hex, skip, flat) => {
            const s = skip || [], fl = flat || [];
            const T = [[ax,ay,zA],[bx,ay,zB],[bx,by,zB],[ax,by,zA]];
            const B = T.map((q) => [q[0], q[1], q[2] - dz]);
            const put = (key, pts, n) => { if (s.indexOf(key) < 0) quad(pts, hex, { normal: n, cull: true, arris: fl.indexOf(key) < 0 }); };
            put('+z', T, faceNormal(T));
            put('-z', [B[3],B[2],B[1],B[0]], faceNormal([B[3],B[2],B[1],B[0]]));
            put('-y', [B[0],B[1],T[1],T[0]], [0,-1,0]);
            put('+y', [T[3],T[2],B[2],B[3]], [0,1,0]);
            put('-x', [B[0],T[0],T[3],B[3]], [-1,0,0]);
            put('+x', [B[1],B[2],T[2],T[1]], [1,0,0]);
          };

          const prism = (ax, bx, ay, by, zA, zB, dz, hex, skip) => {
            const s = skip || [];
            const T = [[ax,ay,zA],[bx,ay,zA],[bx,by,zB],[ax,by,zB]];
            const B = T.map((q) => [q[0], q[1], q[2] - dz]);
            const put = (key, pts, n) => { if (s.indexOf(key) < 0) quad(pts, hex, { normal: n, cull: true }); };
            put('+z', T, faceNormal(T));
            put('-z', [B[3],B[2],B[1],B[0]], faceNormal([B[3],B[2],B[1],B[0]]));
            put('-y', [B[0],B[1],T[1],T[0]], [0,-1,0]);
            put('+y', [T[3],T[2],B[2],B[3]], [0,1,0]);
            put('-x', [B[0],T[0],T[3],B[3]], [-1,0,0]);
            put('+x', [B[1],B[2],T[2],T[1]], [1,0,0]);
          };

          /* LED pásik nesvieti: v dennej scéne je to hliníkový profil s mliečnym
             krytom (pokyn majiteľa, 23. 12. 2026). Farba svetla je v súhrne. */
          const LED_PROFIL = '#8f9496', LED_KRYT = '#fbfaf4';
          const ledRect = (x0, x1, y0, y1, z) => {
            const put = (m, fill, bias, drop) => quad(
              [[x0 - m, y0 - m, z - drop], [x1 + m, y0 - m, z - drop],
               [x1 + m, y1 + m, z - drop], [x0 - m, y1 + m, z - drop]],
              fill, { normal: [0,0,-1], cull: true, edge: false, bias: bias });
            put(4, LED_PROFIL, 384, 0.6);
            put(0, LED_KRYT, 392, 1.4);
          };

          /* bias: a member laid on a face that is drawn as one long quad sorts
             against that quad's centroid, so a short member near the far end of
             it loses and gets painted over. Passing a bias settles it. */
          const boxFaces = (x, y, z, dx, dy, dz, hex, skip, flat, bias, seamlessTop, cleanSurface, material) => {
            const X = x + dx, Y = y + dy, Z = z + dz;
            const s = skip || [], fl = flat || [];
            const put = (key, pts, n) => { if (s.indexOf(key) < 0) quad(pts, hex, {
              normal: n, cull: true,
              /* A clean metal surface still needs a sub-pixel seal where BSP
                 fragments meet.  Removing the stroke altogether exposed the
                 roof behind the fascia at exact side views.  Keep the seal in
                 the face's own colour: it closes raster gaps without drawing
                 a dark outline or changing any world-space dimension. */
              arris: cleanSurface === true ? false : fl.indexOf(key) < 0,
              bias: bias || 0,
              /* Čistý plech nesmie po BSP rozdelení dostať vlasovú medzeru.
                 crispEdges sa preto pri cleanSurface týka každého jeho líca,
                 nie iba hornej plochy. Geometriu ani poradie nemení. */
              seamless: cleanSurface === true || (seamlessTop === true && key === '+z'),
              /* Seal only artificial BSP fragment edges on surfaces explicitly
                 marked clean. This never strokes the source polygon boundary and
                 does not change world-space geometry. */
              sealSplits: cleanSurface === true,
              material: material
            }); };
            put('+z', [[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]], [0,0,1]);
            put('-z', [[x,y,z],[X,y,z],[X,Y,z],[x,Y,z]], [0,0,-1]);
            put('-y', [[x,y,z],[X,y,z],[X,y,Z],[x,y,Z]], [0,-1,0]);
            put('+y', [[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]], [0,1,0]);
            put('-x', [[x,y,z],[x,Y,z],[x,Y,Z],[x,y,Z]], [-1,0,0]);
            put('+x', [[X,y,z],[X,Y,z],[X,Y,Z],[X,y,Z]], [1,0,0]);
          };

          /* Viditeľná hlava spojovacieho prvku sa kreslí ako krátky
             šesťhranný hranol položený priamo na líci dielu. Aktívne Expivi
             dáta neuvádzajú priemer, triedu ani veľkosť kľúča, preto renderer
             tieto parametre nevydáva za technickú špecifikáciu. `os` určuje
             plochu a `sgn` smer, ktorým hlava z líca vystupuje. */
          const skrutkuj = (cx0, cy0, cz0, os, hex, R, sgn, dlzka) => {
            const r = R || 9, sd = sgn || 1, h = dlzka || 7;
            /* Skrutka sa kreslí, až keď je z nej naozaj skrutka.

               Pri dvoch a pol pixeloch na hlavu z nej na obraze nie je
               šesťhran, ale bodka o inom jase než okolie — a tých bodiek sú
               na ráme a na podhľade stovky, takže to vyzerá ako špina. Desať
               pixelov je hranica, za ktorou hlava dostane tvar; dovtedy
               patrí pod rozlíšenie, nie do obrazu. Pri priblížení sa vráti. */
            if (r * 2 < mmNaPixel * 10) return;
            const P = (t, a) => {
              const c = Math.cos(a) * r, d = Math.sin(a) * r;
              if (os === 'x') return [cx0 + sd * t, cy0 + c, cz0 + d];
              if (os === 'y') return [cx0 + c, cy0 + sd * t, cz0 + d];
              return [cx0 + c, cy0 + d, cz0 + sd * t];
            };
            const n = os === 'x' ? [sd, 0, 0] : os === 'y' ? [0, sd, 0] : [0, 0, sd];
            const cap = [];
            for (let i = 0; i < 6; i++) {
              const a = (Math.PI * 2 * i) / 6 + Math.PI / 6;
              const b = (Math.PI * 2 * (i + 1)) / 6 + Math.PI / 6;
              cap.push(P(h, a));
              const c = Math.cos((a + b) / 2), d = Math.sin((a + b) / 2);
              const sideNormal = os === 'x' ? [0,c,d] : os === 'y' ? [c,0,d] : [c,d,0];
              quad([P(0, a), P(h, a), P(h, b), P(0, b)], hex,
                   { normal: sideNormal, cull: false, bias: HEAD_ON_SKIN });
            }
            quad(cap, hex, { normal: n, bias: HEAD_ON_SKIN });
          };
          /* Skrutky sú pozinkované — majú farbu C profilov, nie prístrešku. */
          const skrutkaHlavy = (cx0, cy0, cz0) => {
            const zin = model().rimSoffitHex || '#c2c7cb';
            skrutkuj(cx0, cy0, cz0, 'z', zin, 9, -1, 7);
          };


          if (cacheHit) {
            lastKvAccessoryGeometry = cachedGeometry.accessories || null;
            sceneryObstacles = cachedGeometry.sceneryObstacles || [];
            for (const face of cachedGeometry.faces) { layer = face.layer; quad(face.pts, face.fill, face.opts); }
          } else {
          /* Cast shadow: the roof footprint dropped to the ground and pushed
             along the light. The throw is compressed so it grounds the model
             without pulling the framing off the structure. */
          /* Zamračené nemá slnko, takže nemá ani vrhnutý tieň so smerom.
             Kým sa pri „Zamračené" kreslil ten istý posunutý tieň ako za
             slnka, voľba nemenila skoro nič a pôsobila zbytočne. Pod mrakmi
             ostáva pod prístreškom len mäkké, súmerné stmavnutie. */
          const shSoft = overcast ? 0.16 : 1;
          const shX = 0.22 * H * (-KEY[0] / KEY[2]) * shSoft, shY = 0.22 * H * (-KEY[1] / KEY[2]) * shSoft;

          layer = -3 * ROOF_LAYER;
          if (se > 0.01 || !model().kvGeom) {
            const reach = Math.max(L, W) * 2.4;
            const fx0 = L / 2 - reach, fx1 = L / 2 + reach;
            const fy0 = W / 2 - reach, fy1 = W / 2 + reach;
            const ground = { normal: [0,0,1], raw: true, edge: false, fit: false, aboveHorizon: true };
            quad([[fx0,fy0,0],[fx1,fy0,0],[fx1,fy1,0],[fx0,fy1,0]], 'rgb(226,225,221)', ground);
            /* the paving, laid out from the structure so the joints stay put
               as the model is resized rather than crawling under it */
            const bay = 900;
            const joint = 'rgba(180,179,174,.55)';
            for (let x = Math.ceil(fx0 / bay) * bay; x < fx1; x += bay)
              quad([[x - 6,fy0,0],[x + 6,fy0,0],[x + 6,fy1,0],[x - 6,fy1,0]], joint, { normal: [0,0,1], raw: true, edge: false, fit: false, bias: 1, aboveHorizon: true });
            for (let y = Math.ceil(fy0 / bay) * bay; y < fy1; y += bay)
              quad([[fx0,y - 6,0],[fx1,y - 6,0],[fx1,y + 6,0],[fx0,y + 6,0]], joint, { normal: [0,0,1], raw: true, edge: false, fit: false, bias: 1, aboveHorizon: true });
            /* and a band of the page colour round the outside, so the paving
               has no visible edge of its own */
            const fade = reach * 0.42;
            const veil = (a, b, c, d, al) => quad([a, b, c, d], 'rgba(246,245,243,' + al + ')', { normal: [0,0,1], raw: true, edge: false, fit: false, bias: 2, aboveHorizon: true });
            for (let i = 0; i < 7; i++) {
              const t = i / 7, al = (0.10 + t * 0.20).toFixed(2);
              const gx0 = fx0 + fade * t, gx1 = fx1 - fade * t, gy0 = fy0 + fade * t, gy1 = fy1 - fade * t;
              veil([fx0,fy0,0],[fx1,fy0,0],[fx1,gy0,0],[fx0,gy0,0], al);
              veil([fx0,gy1,0],[fx1,gy1,0],[fx1,fy1,0],[fx0,fy1,0], al);
              veil([fx0,gy0,0],[gx0,gy0,0],[gx0,gy1,0],[fx0,gy1,0], al);
              veil([gx1,gy0,0],[fx1,gy0,0],[fx1,gy1,0],[gx1,gy1,0], al);
            }
          }

          /* Tieň aj svetlo prepadnuté cez lamely ležia na zemi, takže patria
             k podkladu — kreslia sa v background dávke bez hĺbkového testu,
             hneď za dlažbou. Kým boli o vrstvu vyššie, brali sa ako bežné
             priehľadné plochy: pri pohľade spod horizontu vyšla rovina zeme
             pred stĺpy a pruhované svetlo sa kreslilo cez ne. */
          layer = -3 * ROOF_LAYER;
          const shadow = (grow, alpha) => quad([
            [-grow + shX, -grow + shY, 0], [L + grow + shX, -grow + shY, 0],
            [L + grow + shX, W + grow + shY, 0], [-grow + shX, W + grow + shY, 0]
          ], 'rgba(20,22,24,' + alpha + ')', { raw: true, edge: false, fit: false, zemTien: true });
          /* A penumbra is dense at the core and thins quickly at the edge.
             An even alpha across every ring gave a linear ramp, which reads as
             a grey rectangle with soft corners rather than a shadow. */
          /* Slabšie zariadenia kreslia namiesto jedenástich krúžkov štyri.
             Kým tieň vynechali celý, prístrešok na nich visel vo vzduchu.
             Každý z nich nesie krytie troch vynechaných, takže tieň je
             rovnako tmavý, len s hrubším prechodom. */
          const ringAlpha = (i) => {
            const t = 1 - i / 10;
            /* Pod mrakmi je polotieň širší a slabší — svetlo prichádza z celej
               oblohy, nie z jedného smeru. */
            return (0.012 + 0.030 * t * t) * (overcast ? 0.52 : 1);
          };
          const ringStep = lowPowerGraphics ? 3 : 1;
          for (let i = 10; i >= 0; i -= ringStep) {
            let clear = 1;
            for (let j = i; j > i - ringStep && j >= 0; j--) clear *= 1 - ringAlpha(j);
            shadow(40 + i * (overcast ? 42 : 26), +(1 - clear).toFixed(4));
          }

          /* Sun through open blades. Dropping the gaps between them onto the
             ground along the same light is what shows, at a glance, that the
             roof is open - from a low viewpoint the blades themselves still
             overlap into what looks like a closed surface. */
          if (model().roof !== 'panel' && state.louverT > 0.02 && !overcast) {
            const li0 = post, li1 = L - post;
            const nb = (model().lamellas || [])[state.length] || Math.max(4, Math.round((li1 - li0) / 183));
            const lpitch = (li1 - li0) / nb;
            const lang = louverAngle(beam, louverSize().w, state.louverT);
            // widen what counts as covered so the blade shadows between the
            // stripes stay legible instead of closing into one bright patch
            const cover = lpitch * (0.94 * Math.cos(lang) + 0.16);
            if (lpitch - cover > 14) {
              for (let i = 0; i < nb; i++) {
                const c = li0 + lpitch * (i + 0.5);
                const a = c + cover / 2, b = c + lpitch - cover / 2;
                if (b > li1) break;
                quad([
                  [a + shX, post + shY, 0], [b + shX, post + shY, 0],
                  [b + shX, W - post + shY, 0], [a + shX, W - post + shY, 0]
                /* Pruh svetla leží na zemi, takže musí prehrať iba závoje
                   tieňa pod sebou (bias 1 a 2) — nič viac. Bias 1000 ho
                   posadil až za stĺpy a svetlo z podlahy sa potom kreslilo
                   cez ne; na zábere bolo pruhovanie priamo na stĺpe. */
                ], 'rgba(255,247,228,.34)', { raw: true, edge: false, fit: false, bias: 3, zemTien: true });
              }
            }
          }
          layer = 0;

          /* House walls face into the carport, so they take the light on that
             side. They live behind everything, and disappear once the camera
             passes behind them. */
          if (walls.length) {
            layer = -2 * ROOF_LAYER + 1;
            const wallHex = shade('#efece6', 0);
            const over = Math.round(Math.min(1400, Math.max(L, W) * 0.14));
            const wallTop = H + beam + Math.round(H * 0.30);
            /* One wall, one function, so the corner placement gets the same
               wall twice instead of two that drifted apart. */
            const houseWall = (axis, v, nrm, u0, u1, sklo) => {
              const P = (u, z, off) => (axis === 'x'
                ? [u, v + (off || 0) * nrm[1], z]
                : [v + (off || 0) * nrm[0], u, z]);
              const band = (zA, zB, hex, off, extra) => quad(
                [P(u0, zA, off), P(u1, zA, off), P(u1, zB, off), P(u0, zB, off)],
                hex, Object.assign({ normal: nrm, cull: true, edge: false, fit: false, houseWall: true }, extra || {}));
              /* Priehľadná stena (typ bez stĺpov): pergolu je cez ňu vidieť,
                 no je jasné, že stojí medzi stenami. */
              if (sklo) { band(0, wallTop, 'rgba(206,220,228,.30)', 0, { raw: true, cull: false, stenaSklo: true }); return; }
              band(0, wallTop, wallHex);
              // the shadow the roof throws on the wall it is fixed to
              band(H - 40, H + beam, 'rgba(24,26,28,.13)', 1.0, { raw: true, bias: 200 });
            };
            const sklene = placement().glassWalls || [];

            if (walls.indexOf('rear') > -1) houseWall('x', 0, [0, 1, 0], -over, L + over, sklene.indexOf('rear') > -1);
            if (walls.indexOf('left') > -1) houseWall('y', 0, [1, 0, 0], -over, W + over, sklene.indexOf('left') > -1);
            if (walls.indexOf('right') > -1) houseWall('y', L, [-1, 0, 0], -over, W + over, sklene.indexOf('right') > -1);
            if (walls.indexOf('front') > -1) houseWall('x', W, [0, -1, 0], -over, L + over, sklene.indexOf('front') > -1);
            layer = 0;
          }

          /* A car, to give the thing a size the eye can read. Built from the
             same quads as everything else rather than dropped in as a picture:
             the stage is a real projection, so a flat sprite would be right
             from one viewpoint and wrong from the other four and from every
             angle in between. Rough saloon proportions - 4 400 long, 1 810
             wide, 1 440 tall on a 2 640 wheelbase. */
          /* The cars, lofted from those section tables: each station is an
             outline - how wide the body is there, where its roof and its sill
             sit - and the skin is the quads between one station and the next.
             The sill rising at the axles is the wheel arch, and it comes out
             of the data rather than being drawn on afterwards. */
          const drawCars = () => {
            if (!state.car || !CARS[state.car] || !carFits(state.car)) return;
            const car = CARS[state.car];
            const n = carCount();
            const paint = car.hex;
            const glassHex = 'rgb(38,45,54)';
            const tyre = 'rgb(26,27,29)';
            const rimHex = 'rgb(178,182,186)';
            const belt = car.height * 0.62;

            const ring = (sec, cy) => {
              const hw = sec[1], zt = sec[2], zb = sec[3];
              const h = Math.max(1, zt - zb);
              const ez = Math.min(150, h * 0.30);
              const ey = Math.min(hw * 0.34, 190);
              const zbelt = Math.max(zb + ez + 1, Math.min(belt, zt - ez - 1));
              return [
                [cy - hw * 0.80, zb], [cy - hw, zb + ez], [cy - hw, zbelt], [cy - hw, zt - ez],
                [cy - hw + ey, zt], [cy, zt], [cy + hw - ey, zt],
                [cy + hw, zt - ez], [cy + hw, zbelt], [cy + hw, zb + ez], [cy + hw * 0.80, zb],
                [cy - hw * 0.80, zb]          // closed, so there is a floor under it
              ];
            };
            /* Jedenásť rovných úsekov robilo z karosérie skladaný papier —
               rameno medzi strechou a bokom bol ostrý zlom, ktorý chytal
               svetlo ako plochý fasetový trojuholník. Jeden Chaikinov prechod
               zaobli každý roh a zdvojnásobí počet úsekov; až tým sa z tvaru
               stane karoséria. */
            const RING_N = 11;
            const smoothRing = (P) => {
              const out = [];
              for (let i = 0; i < RING_N; i++) {
                const a = P[i], b = P[i + 1];
                out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
                out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
              }
              out.push(out[0].slice());
              return out;
            };

            const bay = W / n;
            for (let i = 0; i < n; i++) {
              const cy = bay * (i + 0.5);
              // stred voľnej časti, teda za boxom, nie stred celej dĺžky
              const bdCar = boxDepthMM();
              const cx = bdCar + (L - bdCar) / 2;
              const x0 = cx - car.length / 2;
              const X = (t) => x0 + car.length * t;
              const S = car.s;
              const rings = S.map((sec) => smoothRing(ring(sec, cy)));

              for (let k = 0; k < S.length - 1; k++) {
                const a = S[k], b = S[k + 1];
                const ra = rings[k], rb = rings[k + 1];
                const xa = X(a[0]), xb = X(b[0]);
                const rake = Math.abs(b[2] - a[2]) > 120;
                /* Sklo sedelo na pevných číslach úsekov. Po zaoblení sedí
                   párny úsek na pôvodnom a nepárny je zrezaný roh medzi
                   dvoma — ten je sklom len vtedy, keď sú sklom obidva,
                   takže sklo nepretečie do laku. */
                const isGlass = (j) => (a[4] && b[4] && (j === 2 || j === 7))
                  || ((a[4] || b[4]) && rake && j >= 3 && j <= 6);
                for (let j = 0; j < ra.length - 1; j++) {
                  const glazed = j % 2 === 0
                    ? isGlass(j / 2)
                    : isGlass((j - 1) / 2) && isGlass((((j - 1) / 2) + 1) % RING_N);
                  quad([
                    [xa, ra[j][0], ra[j][1]], [xb, rb[j][0], rb[j][1]],
                    [xb, rb[j + 1][0], rb[j + 1][1]], [xa, ra[j + 1][0], ra[j + 1][1]]
                  ], glazed ? glassHex : paint, { cull: true, arris: false });
                }
              }
              const cap = (idx, xAt) => quad(rings[idx].map((q) => [xAt, q[0], q[1]]),
                shade(paint, -0.10), { cull: true, arris: false });
              cap(0, X(0));
              cap(S.length - 1, X(1));

              const R = car.wheel / 2;
              const disc = (axX, atY, nrm, hex, r, seg) => {
                const pts = [];
                for (let k = 0; k < seg; k++) {
                  const ang = (Math.PI * 2 * k) / seg + Math.PI / seg;
                  pts.push([axX + Math.cos(ang) * r, atY, R + Math.sin(ang) * r]);
                }
                quad(pts, hex, { normal: nrm, cull: true, edge: false, raw: true });
              };
              const hwOut = car.width / 2;
              [x0 + car.fa, x0 + car.ra].forEach((axX) => {
                [[cy - hwOut + 70, [0, -1, 0]], [cy + hwOut - 70, [0, 1, 0]]].forEach((w) => {
                  disc(axX, w[0], w[1], tyre, R, 14);
                  disc(axX, w[0] + w[1][1] * 6, w[1], rimHex, R * 0.52, 12);
                  disc(axX, w[0] + w[1][1] * 8, w[1], shade(paint, -0.42), R * 0.20, 10);
                });
              });

              const lamp = (t, nrm, hex, zA, zB, inset) => {
                const xAt = X(t) + inset, hwL = hwOut * 0.84;
                [[cy - hwL, cy - hwL * 0.42], [cy + hwL * 0.42, cy + hwL]].forEach((seg) => {
                  quad([[xAt, seg[0], zA], [xAt, seg[1], zA], [xAt, seg[1], zB], [xAt, seg[0], zB]],
                       hex, { normal: nrm, cull: true, edge: false, raw: true, bias: 300 });
                });
              };
              lamp(0.030, [-1, 0, 0], 'rgba(240,240,232,.92)', car.height * 0.40, car.height * 0.52, -4);
              lamp(0.970, [1, 0, 0], 'rgba(168,48,44,.92)', car.height * 0.44, car.height * 0.56, 4);

              /* it stands on the paving, not over it */
              quad([[X(0.05), cy - car.width * 0.44, 4], [X(0.95), cy - car.width * 0.44, 4],
                    [X(0.95), cy + car.width * 0.44, 4], [X(0.05), cy + car.width * 0.44, 4]],
                   'rgba(24,24,24,.18)', { normal: [0, 0, 1], raw: true, edge: false, fit: false });
            }
          };
          drawCars();

          // posts, on the layout the catalogue prescribes
          const xs = postXs();
          const plc = placement();
          if (!plc.noPosts) {
            const pdRoh = postD(), pwRoh = postW();
            /* Koverta: stĺp aj obvodový rám sedia rovnako hlboko pod obrysom,
               teda tesne za zvislým ramenom lemovania. Bez toho by stĺp z
               lemovania vykúkal — alebo naopak rám spred neho. */
            const vsun = kvMeasured() ? kvMeasured().postInset : Number(model().postInset) || 0;
            const rez = (xi) => (kvBand() ? kvStlpRez(xi, xs.length) : { d: pdRoh, w: pwRoh });
            /* Jeden stĺp: pätka, telo, nálepka a hlava. `celo` je stĺp v strede
               zadnej či prednej steny — sedí pod čelným rámom, nie pod bočným. */
            const kresliStlp = (px, py, xi, rz, celo) => {
             const pd = rz.d, pw = rz.w;
              if (walls.indexOf('rear') > -1 && py === 0) return;
              if (walls.indexOf('front') > -1 && py === 1) return;
              if (walls.indexOf('left') > -1 && xi === 0) return;
              if (walls.indexOf('right') > -1 && xi === xs.length - 1) return;
              if (plc.cantilever === 'left' && xi === 0) return;
              if (plc.cantilever === 'right' && xi === xs.length - 1) return;
              if (plc.freePosts && xi !== 0 && xi !== xs.length - 1) return;
              sceneryObstacles.push([px,py,px+pd,py+pw]);
              // the head of a post is always under the roof, never in view
              // where the post meets the ground, tight and dark
              const g0 = Math.round(Math.max(pd, pw) * 0.16);
              const savedLayer = layer;
              layer = -2 * ROOF_LAYER + 2;
              for (let s = 7; s >= 1; s--) {
                const grow = g0 * s;
                // same falloff as the cast shadow: dense at the foot, thin at the edge
                const t = 1 - (s - 1) / 6;
                quad([[px - grow, py - grow, 0], [px + pd + grow, py - grow, 0],
                      [px + pd + grow, py + pw + grow, 0], [px - grow, py + pw + grow, 0]],
                     'rgba(18,20,22,' + (0.018 + 0.052 * t * t).toFixed(4) + ')',
                     { raw: true, edge: false, fit: false, normal: [0,0,1], zemTien: true });
              }
              layer = savedLayer;
              /* The water exits are at one end, so the posts there stand
                 lower - "resulting in poles of different heights". */
              const lift = fallShown && panelRoof ? Math.round(fall * (1 - (px + pd / 2) / L)) : 0;
              /* Oceľové stĺpy Koverta stoja na kotevnej pätke — na každej
                 fotke realizácie je pod stĺpom svetlá doska väčšia než profil.
                 Soltec ju v cenníku nemá a bez tohto prepínača ju nedostane. */
              /* Kotevná pätka je v modeli Koverta 250 × 250 mm a od zeme
                 vybieha 550 mm hore ako objímka okolo stĺpa. Kreslí sa doska
                 aj tá objímka, lebo na fotkách je vidieť oboje. */
              /* Vonkajšie kotvenie Soltec (cenník str. 100): platňa 250 × 250 mm,
                 štyri skrutky M16 v rozstupe 200 mm (stĺp 120) alebo 190 mm
                 (stĺp 150). Kreslí sa, len keď si ho zákazník vyberie. */
              if (!BIO.basePlates && state.anchor && state.anchor !== 'none') {
                const cx = px + pd / 2, cy = py + pw / 2, roz = (post === 150 ? 190 : 200) / 2;
                const kov = state.anchor === 'coated' ? frame : state.anchor === 'inox' ? '#cfd3d5' : '#b9bfc2';
                boxFaces(cx - 125, cy - 125, 0, 250, 250, 10, kov, [], SHAFT, 0, false, true, state.anchor === 'coated' ? undefined : 'zinc');
                [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((k) => {
                  skrutkuj(cx + k[0] * roz, cy + k[1] * roz, 10, 'z', '#8d9498', 12, 1, 6);
                });
              }
              if (BIO.basePlates) {
                const pl = Number(model().plate) || Math.round(Math.max(pd, pw) * 1.6);
                const pth = Math.max(8, Math.round(pl * 0.05));
                const cx = px + pd / 2, cy = py + pw / 2;
                const plateHex = model().roofKit === 'koverta' ? frame : '#c9ccce';
                /* Spodok pätky sa musí uzavrieť. Kamera ide pod prístrešok a
                   do otvorenej dosky bolo vidieť zvnútra. */
                boxFaces(cx - pl / 2, cy - pl / 2, 0, pl, pl, pth, plateHex, [], SHAFT, 0, false, true);
                /* Na oficiálnych rendroch sú v doske štyri skrutky do betónu,
                   po jednej v každom rohu. Bez nich vyzerala doska ako
                   podložený plech. */
                const roz = pl / 2 - Math.max(16, Math.round(pl * 0.11));
                [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((k) => {
                  skrutkuj(cx + k[0] * roz, cy + k[1] * roz, pth, 'z',
                           shade('#c9ccce', -0.34), Math.max(5, Math.round(pl * 0.028)), 1, 5);
                });
                /* Medzi doskou a stĺpom je krátka pozinkovaná objímka. Na
                   rendroch je z nej vidieť pás asi na tretinu šírky stĺpa —
                   celých 615 mm z modelu Expivi na fotkách realizácií nie je. */
                const objH = model().roofKit === 'koverta' ? 0 : (Number(model().plateSleeve) || 0);
                if (objH) {
                  const g = Math.max(3, Math.round(Math.min(pd, pw) * 0.035));
                  boxFaces(px - g, py - g, pth, pd + 2 * g, pw + 2 * g, objH,
                           model().roofKit === 'koverta' ? plateHex : shade('#c9ccce', -0.06), ['+z', '-z'], SHAFT, 0, false, model().roofKit === 'koverta');
                }
              }
              /* Soltec je hliníkový profil s ostrou hranou. Koverta je oceľový
                 jakl — štvorcový prierez, ale hrany zaoblené, a na modeli to
                 vidno hneď. Kreslí sa ako hranol s dvanásťuholníkovým prierezom:
                 štyri rovné líca a v každom rohu dva krátke úkosy, čo v tejto
                 mierke zaoblenie prečíta. */
              if (model().roofKit === 'koverta') {
                /* Nálepka s logom patrí takmer na vrch stĺpa, na líce, ktoré
                   vidno zo strany, kde parkuje auto — nie do polovice výšky,
                   kde sa strácala za autom aj za očami. Jej horná hrana je
                   preto tesne pod hlavou stĺpa. */
                /* Nálepka patrí na líce, ktoré vidno pri vjazde. Vchádza sa
                   od odkvapu: v dátach Koverty je práve tá strana pomenovaná
                   „Predná" (interne `right`, stena na x = L). Doteraz bola
                   nálepka na bočnom líci toho istého stĺpa, teda kolmo na
                   pohľad vodiča — ten ju videl až keď prešiel okolo. Sedí
                   preto na čelnom líci posledného radu, tesne pod hlavou. */
                if(px===xs[xs.length-1] && py>W/2){
                  const w=pw*.86,h=w/4.4,y=py+(pw-w)/2,x=px+pd+0.6;
                  const z=H+lift-h-Math.max(70,Math.round(H*0.04));
                  /* Poradie rohov určuje, ako sadne textúra: pri pohľade
                     zvonku ide prvý roh doprava, inak sa nápis zrkadlí. */
                  quad([[x,y+w,z],[x,y,z],[x,y,z+h],[x,y+w,z+h]],'#ffffff',
                    {normal:[1,0,0],cull:true,edge:false,decal:true});
                }
                /* Pri päte stĺpa nie je nič. Majiteľ si kotviace krytky
                   výslovne neželá: na fotkách realizácií je od pätky po hlavu
                   čistý jakl a všetko, čo tam renderer dokresľoval, pôsobilo
                   ako navlečená matica. */
              }
              if (BIO.roundPosts) {
                /* Jakl má hrany len zrazené, nie oblé. Kým bol polomer 16 %
                   šírky, mal stĺp cez celé líce mäkký prechod a čítal sa ako
                   rúra — na oficiálnych rendroch Koverty sú pritom dve rovné
                   líca a medzi nimi ostrá hrana. */
                const r = Math.max(6, Math.min(pd, pw) * 0.075);
                const zTopP = H + lift;
                /* Obrys sa obchádza proti smeru hodinových ručičiek: rovné líce,
                   oblúk v rohu, rovné líce. Predtým sa body kládli po rohoch
                   nezávisle, obrys sa krížil sám so sebou a na boku stĺpa z toho
                   vznikli nezmyselné fazety. */
                /* Jeden skutočný úkos na rohu. Päť mikrofacetov na každom
                   rohu sa v mierke konfigurátora menilo na zvislé svetlé a
                   tmavé pruhy, hoci reálny jakl má čisté rovné líca. */
                const SEG = 6;
                const cs = [];
                [[px + r, py + r, Math.PI, 1.5 * Math.PI],
                 [px + pd - r, py + r, 1.5 * Math.PI, 2 * Math.PI],
                 [px + pd - r, py + pw - r, 0, 0.5 * Math.PI],
                 [px + r, py + pw - r, 0.5 * Math.PI, Math.PI]].forEach((c) => {
                  for (let k = 0; k <= SEG; k++) {
                    const t = c[2] + (c[3] - c[2]) * (k / SEG);
                    cs.push([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, Math.cos(t), Math.sin(t)]);
                  }
                });
                const n = cs.length;
                for (let i = 0; i < n; i++) {
                  const a = cs[i], b = cs[(i + 1) % n];
                  const nx = b[1] - a[1], ny = a[0] - b[0];
                  const ln = Math.hypot(nx, ny) || 1;
                  quad([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], zTopP], [a[0], a[1], zTopP]],
                       frame, { normal: [nx / ln, ny / ln, 0], vertexNormals: [[a[2],a[3],0],[b[2],b[3],0],[b[2],b[3],0],[a[2],a[3],0]], cull: true, arris: false, seamless: true });
                }
              } else {
                /* Stĺp bez kotevnej dosky stojí priamo na zemi, takže jeho
                   spodok je zdola vidieť. Kým sa dno vynechávalo, bol z
                   podhľadu otvorený profil. Hlavu zakrýva hlavová platňa. */
                boxFaces(px, py, 0, pd, pw, H + lift, frame, ['+z'], SHAFT);
              }
              /* Skrutky. Sedia hore, kde stĺp dosadá na obvodový profil —
                 nie na jeho hranách. Na každej z dvoch protiľahlých strán sú
                 dve vedľa seba. Stĺp na okraji prístrešku má tú dvojicu tesne
                 pri sebe, stĺp v poli ju má rozloženú po šírke líca. */
              /* Hlava stĺpa. Dole má stĺp kotevnú pätku, hore to isté: platňu
                 privarenú k stĺpu, ktorá dosadá pod spodnú pásnicu C profilu
                 a je k nej pritiahnutá dvomi skrutkami. Rohový stĺp má platne
                 na dvoch susedných stranách — jedna sa skrutkuje do bočného
                 rámu, druhá do čelného; stĺp v poli ich má oproti sebe.
                 Skrutky idú zdola cez pásnicu, takže zhora ich vidieť nie je. */
              /* Platne hlavy sú pod strechou a za lemovaním — zhora ich vidieť
                 nemôže. Kreslili sa ale aj vtedy a na spoji, kde maliarske
                 triedenie rozdelí veľkú plochu strechy, im vykukol pixel. */
              if (BIO.headPlates) {
                /* Expivi complete scenes put the column top exactly at the
                   bottom of the side perimeter frame. The renderer lifts that
                   frame by 2 mm only to avoid coplanar BSP artefacts, so the
                   visual head plate must bridge the same artificial 2 mm or it
                   would levitate below the member it is supposed to fix. */
                const zH = H + lift + (model().roofKit === 'koverta' ? 2 : 0);
                /* Platňa hlavy zostáva rendererovým detailom 110 × 58 × 8.
                   Aktívna Expivi scéna ju nerozkladá ako samostatný merateľný
                   komponent, preto tieto rozmery ani veľkosť viditeľných hláv
                   skrutiek nie sú prezentované ako výrobné kóty. */
                const hp = 58;                                    // vyloženie platne
                const sir = 110;                                  // dĺžka platne
                const th = 8;
                /* Platňa hlavy je pozinkovaný plech ako rám a väznice — na
                   oficiálnych rendroch je pod stĺpom svetlá, nie tmavá. */
                const hlava = model().roofKit === 'koverta' ? frame : (model().rimSoffitHex ? shade(model().rimSoffitHex, -0.06) : shade(frame, -0.30));
                const rohovy = Boolean(rz.roh);
                /* Platňa leží pod pásnicou a jej horné líce sa jej dotýka. */
                const plat = (x0, y0, dx, dy) => {
                  boxFaces(x0, y0, zH - th, dx, dy, th, hlava, ['+z'], SHAFT, 0, false, model().roofKit === 'koverta');
                  const cx0 = x0 + dx / 2, cy0 = y0 + dy / 2;
                  const vodo = dx > dy;
                  const roz = (vodo ? dx : dy) * 0.30;
                  [-1, 1].forEach((sd) => {
                    /* Head starts exactly on the plate underside.
                       The old -1 mm render offset left a literal air gap. */
                    skrutkaHlavy(vodo ? cx0 + sd * roz : cx0,
                                 vodo ? cy0 : cy0 + sd * roz, zH - th);
                  });
                };
                /* Rozhoduje skutočná rola stĺpa, nie jeho index v rade.
                   - Rohový 150 × 150 stĺp stojí pod stykom bočného a čelného
                     rámu: jedna platňa ide po bočnom ráme, druhá do čelného.
                   - Nerohový stĺp končí na spodku BOČNÉHO rámu.
                     Väznica je v aktívnych Expivi scénach o 40 mm vyššie a
                     pripája sa k bočnému rámu vlastnými uholníkmi. Preto má
                     nerohový stĺp iba platne vedené po bočnom ráme; žiadna
                     platňa nesmie smerovať naprieč do väznice ani k vzdialenému
                     čelnému rámu. To odstraňuje plávajúcu konzolu na 4-stĺpovej
                     zostave, kde prvý/posledný index nie je skutočný roh. */
                const kBoku = py < W / 2;
                const cy = py + pw / 2, cx = px + pd / 2;
                if (rohovy) {
                  const dnu = xi === 0 ? 1 : -1;              // po bočnom ráme smerom do poľa
                  if (dnu > 0) plat(px + pd, cy - sir / 2, hp, sir);
                  else plat(px - hp, cy - sir / 2, hp, sir);
                  if (kBoku) plat(cx - sir / 2, py + pw, sir, hp);
                  else plat(cx - sir / 2, py - hp, sir, hp);
                } else if (celo) {
                  /* Stĺp v strede čela nesie čelný rám, ktorý beží cez šírku —
                     platne idú po ňom, na obe strany stĺpa. */
                  plat(cx - sir / 2, py - hp, sir, hp);
                  plat(cx - sir / 2, py + pw, sir, hp);
                } else {
                  plat(px - hp, cy - sir / 2, hp, sir);
                  plat(px + pd, cy - sir / 2, hp, sir);
                }
              }
            };
            if (kvBand()) {
              kvMiestaStlpov().forEach((mi) => kresliStlp(mi.px, mi.py, mi.xi, mi.rz, mi.celo));
            } else {
              xs.forEach((px, xi) => {
                const rz = rez(xi);
                [vsun, W - rz.w - vsun].forEach((py) => kresliStlp(px, py, xi, rz, false));
              });
            }
          }

          /* Odkvap. Voda z pultovej strechy Koverta steká po spáde k nižšej
             hrane a odtiaľ do zvodu pri rohovom stĺpe. Žľab beží po celej
             hrane schovaný za lemovaním, takže zdola z neho vidno pozinkovaný
             pás; zvod ide dole popri stĺpe vo farbe konštrukcie. */
          /* Konzola pod previsom. Kde ubudol rad stĺpov, strecha na tom konci
             prečnieva a na fotkách realizácií ju drží trojuholníkový plech
             medzi stĺpom a spodkom rámu. Bez neho previs visí vo vzduchu. */
          if (plc.cantilever && !plc.noPosts && xs.length > 1) {
            const left = plc.cantilever === 'left';
            const xi = left ? 1 : xs.length - 2;
            const px = xs[xi];
            /* Koverta must anchor the brace to the actual post face. The old
               generic `post=120` is a Soltec-era visual scalar and is wrong
               for Koverta's active square sections. Keep the brace's
               visual thickness heuristic, but derive every physical contact
               point from the active post section. */
            const kovertaContact = Boolean(kvBand());
            const rr = kovertaContact ? kvStlpRez(xi, xs.length) : { d: post, w: post };
            const pd = rr.d, pw = rr.w;
            /* Preserve Soltec byte-for-byte geometry semantics here: its
               historical brace rows were at Y=0/W-post. Koverta alone may use
               its measured/configured inset. */
            const vsunBrace = kovertaContact
              ? (kvMeasured() ? kvMeasured().postInset : Number(model().postInset) || 0)
              : 0;
            const gap = left ? px : (L - pd - px);
            const reach = Math.max(180, Math.min(520, gap * 0.42));
            const drop = Math.max(220, Math.min(560, H * 0.22));
            const contactScale = Math.min(pd, pw);
            const t = Math.max(10, Math.round(contactScale * 0.16));
            const zTopBrace = H - Math.round(contactScale * 0.10);
            const xTip = left ? px - reach : px + pd + reach;
            const xHeel = left ? px : px + pd;
            [vsunBrace, W - pw - vsunBrace].forEach((py) => {
              if (walls.indexOf('rear') > -1 && py === vsunBrace) return;
              if (walls.indexOf('front') > -1 && py !== vsunBrace) return;
              const yc = py + pw / 2;
              const y0 = yc - t / 2, y1 = yc + t / 2;
              const A = [xHeel, zTopBrace], B = [xTip, zTopBrace], C = [xHeel, zTopBrace - drop];
              [[y0, [0, -1, 0]], [y1, [0, 1, 0]]].forEach(([y, n]) => {
                quad([[A[0], y, A[1]], [B[0], y, B[1]], [C[0], y, C[1]]], frame,
                     { normal: n, cull: true });
              });
              // the sloping edge, so the plate reads as a solid and not a decal
              quad([[B[0], y0, B[1]], [C[0], y0, C[1]], [C[0], y1, C[1]], [B[0], y1, B[1]]],
                   shade(frame, -0.10), { normal: left ? [-1, 0, -1] : [1, 0, -1], cull: true });
            });
          }

          // side infills
          const plcInf = placement();
          /* Stojí v rade `py` (0 zadný, 1 predný) na mieste `xi` stĺp?
             Presne rovnaké pravidlá ako kresliStlp vyššie — výplň sa delí a
             končí len pri stĺpoch, ktoré naozaj stoja. */
          const stlpStoji = (xi, n, py) => {
            if (plcInf.noPosts) return false;
            if (py === 0 && walls.indexOf('rear') > -1) return false;
            if (py === 1 && walls.indexOf('front') > -1) return false;
            if (walls.indexOf('left') > -1 && xi === 0) return false;
            if (walls.indexOf('right') > -1 && xi === n - 1) return false;
            if (plcInf.cantilever === 'left' && xi === 0) return false;
            if (plcInf.cantilever === 'right' && xi === n - 1) return false;
            if (plcInf.freePosts && xi !== 0 && xi !== n - 1) return false;
            return true;
          };
          const infill = (side) => {
            const kind = state.sides[side];
            if (kind === 'open') return;
            /* Hlava výplne dosadá pod rám. Na rovnom ráme je to stále H, na
               priznanom spáde stúpa spolu s ním — inak nad stenou ostane pás
               denného svetla vysoký ako celý spád. Bočná stena beží pozdĺž
               dĺžky, takže sa jej hlava počíta pre každé pole zvlášť (nižšie
               ako `zHead`); čelná stojí na jednom mieste dĺžky a má jednu. */
            const kvAnchor = kvWallAnchor(side);
            /* Guide/head proportions remain renderer-only visual proportions.
               For Koverta their scale follows the actual current supporting
               post sections; no manufacturing dimension is inferred here. */
            const guideRef = kvAnchor ? kvAnchor.guideScale : post;
            const gw = Math.round(guideRef * 0.42);
            const back = Math.round(gw * 0.62);
            const open = Math.max(0, Math.min(1, (state.sideOpen || {})[side] || 0));

            let a, b, axis, out;
            if (kvAnchor) {
              axis = kvAnchor.axis;
              out = kvAnchor.out;
              if (axis === 'x') {
                a = [kvAnchor.runFrom, kvAnchor.vFace, 0];
                b = [kvAnchor.runTo, kvAnchor.vFace, 0];
              } else {
                a = [kvAnchor.vFace, kvAnchor.runFrom, 0];
                b = [kvAnchor.vFace, kvAnchor.runTo, 0];
              }
            } else {
              /* Výplň končí pri rohovom stĺpe — ale len tam, kde stĺp naozaj
                 stojí. Rovnaké pravidlá ako kresliStlp: pri stene domu stĺp nie
                 je (rám sa podľa cenníka Soltec kotví do steny skrutkami M16),
                 pri type „Bez stĺpov" nie je v žiadnom rohu a pri konzole
                 chýba na jej strane. Tam vodiaca lišta stojí priamo v rohu
                 a roleta či panel vyplnia celý otvor — inak ostal pri stene
                 alebo v rohu pás svetla široký ako stĺp. */
              const nStlp = Math.max(1, postXs().length);
              const pri = (rx, ry) => (stlpStoji(rx ? nStlp - 1 : 0, nStlp, ry) ? post : 0);
              if (side === 'rear')  { a = [pri(0, 0), 0, 0]; b = [L - pri(1, 0), 0, 0]; axis = 'x'; out = -1; }
              if (side === 'front') { a = [pri(0, 1), W, 0]; b = [L - pri(1, 1), W, 0]; axis = 'x'; out = 1; }
              if (side === 'left')  { a = [0, pri(0, 0), 0]; b = [0, W - pri(0, 1), 0]; axis = 'y'; out = -1; }
              if (side === 'right') { a = [L, pri(1, 0), 0]; b = [L, W - pri(1, 1), 0]; axis = 'y'; out = 1; }
            }

            const vFace = axis === 'x' ? a[1] : a[0];
            let runFrom = axis === 'x' ? a[0] : a[1];
            const runTo = axis === 'x' ? b[0] : b[1];
            /* Kde stojí box, výplň začína až za ním (pozri boxNaStrane). */
            const boxUsek = boxNaStrane(side);
            if (boxUsek) runFrom = Math.max(runFrom, boxUsek[1]);
            if (runTo - runFrom < 200) return;

            /* the posts standing inside this run divide it into bays */
            /* Lamelová stena Koverta je jedno pole cez celú stranu: lamely
               prebiehajú od rohu k rohu a stĺp stojí za nimi. Kým sa aj ona
               delila stĺpmi, mala uprostred zvislý rám a lamela sa lámala na
               polovicu — na stavbe je to jeden kus. Ostatné výplne sú panely
               a rolety, tie sa medzi stĺpy naozaj vkladajú. */
            const oneField = model().roofKit === 'koverta' && Boolean(KV_MAT[kind]);
            const cuts = [];
            if (axis === 'x' && !oneField) {
              const rowXs = postXs();
              rowXs.forEach((px, xi) => {
                /* Soltec: stĺp, ktorý v tomto osadení nestojí (pri stene, typ
                   „Bez stĺpov", stredné pri voľnom rozmiestnení), výplň nedelí —
                   inak by na jeho mieste ostala svetlá medzera. */
                if (!kvAnchor && !stlpStoji(xi, rowXs.length, side === 'rear' ? 0 : 1)) return;
                /* Only the cut around a real post is structural here. Koverta
                   cannot use the generic 120 mm width: its active section may
                   be 190 mm along X. The overall accessory run remains owned
                   by the side/accessory rules and is not reinterpreted here. */
                const pd = kvBand() ? kvStlpRez(xi, rowXs.length).d : post;
                if (px > runFrom - 1 && px + pd < runTo + 1) cuts.push([px, px + pd]);
              });
            }
            const bays = [];
            let cursor = runFrom;
            cuts.sort((m, n) => m[0] - n[0]).forEach((c) => {
              if (c[0] - cursor > 200) bays.push([cursor, c[0]]);
              cursor = c[1];
            });
            if (runTo - cursor > 200) bays.push([cursor, runTo]);
            if (!bays.length) bays.push([runFrom, runTo]);

            const outward = axis === 'x' ? [0, out, 0] : [out, 0, 0];
            const norm = facing(outward) > 0 ? outward : outward.map((v) => -v);
            const wallBase = layer;
            // Keep infills near their physical plane. Giant forced layers made
            // rear panels punch through nearer posts, or hid whole posts.
            layer = wallBase + (facing(outward) > 0 ? 1200 : -1200);
            const vSpan = (p, q) => (out < 0 ? [vFace + p, vFace + q] : [vFace - q, vFace - p]);
            const railHex = shade(sideHex, -0.06);
            const endsX = axis === 'x' ? ['-x', '+x'] : ['-y', '+y'];

            bays.forEach((bay, bayI) => {
              const u0 = bay[0], uLen = bay[1] - bay[0];
              if (uLen < 120) return;
              const zHead = axis === 'x' ? headZ((bay[0] + bay[1]) / 2) : headZ(vFace);

              const memb = (t0, t1, zA, zB, p, q, hex, skip, flat) => {
                const uA = u0 + uLen * t0, uB = u0 + uLen * t1;
                const v = vSpan(p, q);
                if (uB - uA <= 0.2 || zB - zA <= 0.2) return;
                if (axis === 'x') boxFaces(uA, v[0], zA, uB - uA, v[1] - v[0], zB - zA, hex, skip, flat);
                else boxFaces(v[0], uA, zA, v[1] - v[0], uB - uA, zB - zA, hex, skip, flat);
              };
              /* Like pane, but its two ends sit at different depths - a leaf
                 caught mid-fold is not parallel to the opening. */
              const foldPane = (t0, t1, zA, zB, pA, pB, hex, extra) => {
                const uA = u0 + uLen * t0, uB = u0 + uLen * t1;
                if (zB - zA <= 0.2) return;
                const vA = vSpan(pA, pA)[0], vB = vSpan(pB, pB)[0];
                const P = (u, v, z) => (axis === 'x' ? [u, v, z] : [v, u, z]);
                quad([P(uA, vA, zA), P(uB, vB, zA), P(uB, vB, zB), P(uA, vA, zB)], hex,
                     Object.assign({ normal: norm, edge: false }, extra || {}));
              };
              const pane = (t0, t1, zA, zB, p, hex, extra) => {
                const uA = u0 + uLen * t0, uB = u0 + uLen * t1;
                if (uB - uA <= 0.2 || zB - zA <= 0.2) return;
                const v = vSpan(p, p)[0];
                const P = (u, z) => (axis === 'x' ? [u, v, z] : [v, u, z]);
                quad([P(uA, zA), P(uB, zA), P(uB, zB), P(uA, zB)], hex,
                     Object.assign({ normal: norm, edge: false }, extra || {}));
              };
              /* Courses are set out from the ground, so a board keeps its
                 height and its tone across every panel it runs behind. */
              const clad = (t0, t1, zA, zB, depth, pitch, hex, timber) => {
                const k0 = Math.floor(zA / pitch), k1 = Math.ceil(zB / pitch);
                if (k1 - k0 > 60) return;                   // absurd height, draw nothing
                const stride = timber ? cladStride : 1;
                for (let k = k0; k < k1; k += stride) {
                  const a = Math.max(zA, k * pitch), b = Math.min(zB, (k + stride) * pitch);
                  if (b - a < 2) continue;
                  const tone = timber ? boardTone(k, hex) : (hex || shade(sideHex, 0.12));
                  if (!timber) {
                    pane(t0, t1, a, b, depth, tone,
                         { raw: true, edgeHex: shade(sideHex, -0.22) });
                    continue;
                  }
                  const span = b - a;
                  const gap = span * 0.2;
                  // A board has a real 24 mm section on a fixed track. Empty
                  // joints are gaps, not dark paint under a coplanar face.
                  memb(t0, t1, a + gap, b, depth - 10, depth + 10, tone, [], SHAFT);

                }
              };
              const boards = (t0, t1, zA, zB, depth) => clad(t0, t1, zA, zB, depth, COURSE, LARCH, true);
              /* Lamely sa rozpočítajú na celú výšku poľa, takže horná dosadne
                 pod hlavový profil a spodná na sokel — na fotkách nikde nie je
                 useknutá lamela. Drevo dostáva svoju kresbu, hliník ide v
                 odtieni konštrukcie, WPC v kompozitnom hnedosivom tóne. */
              const slats = (t0, t1, zA, zB, depth, mat) => {
                /* Rozteč aj výška lamely sú odmerané, nie dopočítané z výšky
                   poľa: v modeli je lamiel štrnásť od 298 mm po 2 218 mm bez
                   ohľadu na to, aký vysoký je prístrešok. Keď sa doň celý ten
                   rad nezmestí, oreže sa zhora — tak, ako sa oreže aj na
                   stavbe. */
                const od = Math.max(zA, KV_SLAT.od);
                const po = Math.min(zB, KV_SLAT.po);
                if (po - od < KV_SLAT.vyska) return;
                const d = Math.min(KV_SLAT.hrubka, Math.max(12, gw * 0.62));
                /* KV_SLAT.zapust seats each Koverta slat inside both vertical guides.
                   Only the concealed ends grow; visible pitch/height stay unchanged. */
                const embed = Math.min(KV_SLAT.zapust, Math.max(0, gw - 2)) / Math.max(1, uLen);
                const slatT0 = Math.max(0, t0 - embed);
                const slatT1 = Math.min(1, t1 + embed);
                const n = Math.min(KV_SLAT.kusov, Math.floor((po - od + (KV_SLAT.pitch - KV_SLAT.vyska)) / KV_SLAT.pitch));
                for (let i = 0; i < Math.min(n, 40); i++) {
                  const a = od + KV_SLAT.pitch * i;
                  const tone = mat === 'drevo' ? boardTone(i, KV_TONE.drevo)
                    : mat === 'wpc' ? boardTone(i * 7, KV_TONE.wpc)
                    : sideHex;
                  memb(slatT0, slatT1, a, a + KV_SLAT.vyska, depth - d / 2, depth + d / 2, tone, [], SHAFT);
                }
              };

              /* ZIP K130 (cenník 2026, str. 72): kazeta 120 × 130 mm. */
              const headTop = kind === 'zip' ? 130 : gw;
              const gt = gw / Math.max(1, uLen);
              const startEnd = axis === 'x' ? ['-x', '+z'] : ['-y', '+z'];
              const finishEnd = axis === 'x' ? ['+x', '+z'] : ['+y', '+z'];

              const kvSlatWall = model().roofKit === 'koverta' && Boolean(KV_MAT[kind]);
              let zTop;
              let zBase;
              if (kvSlatWall) {
                /* Koverta lamely majú rám iba okolo skutočného poľa lamiel.
                   Spodný profil preto začína pri poli lamiel, nie na zemi. */
                zBase = Math.max(0, KV_SLAT.od);
                zTop = Math.min(zHead, KV_SLAT.po);
                /* Horný profil sedí tesne na hornej lamele, rovnako ako spodný
                   pri spodnej — nie hore pod strechou s medzerou nad lamelami. */
                const lamelaOd = zBase + gw;
                const kusov = Math.min(KV_SLAT.kusov, Math.floor((zTop - gw - lamelaOd + (KV_SLAT.pitch - KV_SLAT.vyska)) / KV_SLAT.pitch));
                if (kusov > 0) zTop = Math.min(zTop, lamelaOd + KV_SLAT.pitch * (Math.min(kusov, 40) - 1) + KV_SLAT.vyska + gw);
                const frameZ0 = zBase;
                const frameZ1 = Math.max(frameZ0 + gw, zTop);
                memb(0, gt, frameZ0, frameZ1, 0, gw, railHex, bayI === 0 ? startEnd : ['+z'], SHAFT);
                memb(1 - gt, 1, frameZ0, frameZ1, 0, gw, railHex, bayI === bays.length - 1 ? finishEnd : ['+z'], SHAFT);
                memb(0, 1, frameZ0, Math.min(frameZ1, frameZ0 + gw), 0, gw, railHex, endsX, SHAFT);
                memb(0, 1, Math.max(frameZ0, frameZ1 - gw), frameZ1, 0, gw, railHex, endsX, SHAFT);
                /* Pri strednom stĺpe má stena tú istú zvislú lištu ako v rohu:
                   lamely do nej vchádzajú z oboch strán (pripomienka majiteľa
                   z 20. 12. 2026). Lišta je o šírku vodiacej lišty širšia než
                   stĺp na každú stranu, v tej istej rovine ako rohové. */
                (kvAnchor && kvAnchor.cuts ? kvAnchor.cuts : []).forEach((c) => {
                  const a0 = c[0] - gw, a1 = c[1] + gw;
                  if (a1 <= u0 || a0 >= u0 + uLen) return;
                  memb(Math.max(0, (a0 - u0) / uLen), Math.min(1, (a1 - u0) / uLen),
                       frameZ0, frameZ1, 0, gw, railHex, ['+z', '-z'], SHAFT);
                });
              } else {
                // guides down both sides of the bay and the head over the top
                memb(0, gt, 0, zHead, 0, gw, railHex, bayI === 0 ? startEnd : ['+z'], SHAFT);
                memb(1 - gt, 1, 0, zHead, 0, gw, railHex, bayI === bays.length - 1 ? finishEnd : ['+z'], SHAFT);
                memb(0, 1, zHead - headTop, zHead, 0, kind === 'zip' ? Math.min(120, post) : gw, railHex, endsX, SHAFT);

                zTop = zHead - headTop;
                /* A door runs to the floor - it is the way out. Only the fixed
                   walls stand off it, which is where that reveal belongs. */
                const onFloor = kind === 'zip' || kind === 'g1' || kind === 'g2'
                             || kind === 'h50l' || kind === 'h50a';
                zBase = onFloor ? 0 : Math.round(gw * 0.55);
                if (kind !== 'zip') memb(gt, 1 - gt, 0, zBase, 0, gw, shade(sideHex, -0.14), endsX, SHAFT);
              }

              /* Krídla z ponuky sa rozdelia medzi polia podľa ich šírky. Kým sa
                 do každého poľa kreslil celý počet, mal prístrešok so
                 stredným stĺpom krídel dvakrát toľko. */
              const leaves = (() => {
                const spolu = sideLeaves(kind, sideSpan(side));
                if (!spolu || bays.length < 2) return spolu;
                const sirky = bays.map((b) => b[1] - b[0]);
                const pocty = sirky.map(() => 2);
                for (let k = spolu - 2 * bays.length; k > 0; k--) {
                  let kam = 0;
                  sirky.forEach((s, q) => { if (s / pocty[q] > sirky[kam] / pocty[kam]) kam = q; });
                  pocty[kam]++;
                }
                return pocty[bayI];
              })();

              if (kind === 'zip') {
                /* the screen rolls into its own cassette: the fabric shortens
                   from the bottom and the weighted bar rides up with it */
                const barH = 53;
                const travel = zTop - barH;
                const barZ = travel * open;
                if (barZ < travel - 1) {
                  /* ZIP je jedna súvislá tkanina napnutá v bočných lištách.
                     Vodorovné pásy každých ~95 mm tu nemajú čo hľadať — na
                     bočnej stene sa v axonometrii premietali ako šikmé linky
                     a pôsobili ako vzor na látke. Ostáva rovná priesvitná
                     plocha, cez ktorú presvitá konštrukcia za ňou. */
                  /* Screen s priepustnosťou 3 – 6 % (cenník str. 73): matná
                     tkanina, cez ktorú sa okolie len tuší. K svetlému rámu
                     patrí svetlá tkanina, k tmavému tmavosivá. */
                  const rgbR = window.KvRender3D ? window.KvRender3D.rozlozFarbu(frame) : [0, 0, 0];
                  const svetly = 0.2126 * rgbR[0] + 0.7152 * rgbR[1] + 0.0722 * rgbR[2] > 0.35;
                  pane(gt, 1 - gt, barZ + barH, zTop, back, svetly ? 'rgba(206,202,193,.95)' : 'rgba(80,85,89,.978)',
                       { raw: true, seamless: true, material: 'latka' });
                }
                memb(gt, 1 - gt, barZ, barZ + barH, back - 14, back + 16, shade(sideHex, -0.42), endsX, SHAFT);
              } else if (leaves) {
                const glazed = kind === 'g1' || kind === 'g2';
                /* H50: rám krídla 50 × 40 mm (cenník 2026, str. 78 – 79). */
                const h50 = kind === 'h50l' || kind === 'h50a';
                const fr = h50 ? 50 / uLen : Math.max(0.006, gt * 0.55);
                const frD = h50 ? 20 : Math.round(gw * 0.34);
                const track = Math.round(gw * 0.30);
                const HRANA_SKLA = '#a9bcbb';
                memb(gt, 1 - gt, zBase, zBase + track, back - frD, back + frD, shade(sideHex, -0.18), endsX, SHAFT);
                const zA = zBase + track, zB = zTop;
                const w = (1 - 2 * gt) / leaves;
                if (kind === 'g2') {
                  /* G2 is the folding system, not the sliding one: the leaves
                     are hinged in a run and concertina toward one stile, so
                     alternate hinges stand proud of the opening while the
                     leaves between them lie at an angle. Folded flat the book
                     allows "min. 32 mm x stevilo panelov", so the pack keeps
                     that thickness rather than collapsing into the stile. */
                  const wReal = w * uLen;
                  const ang = open * (Math.PI / 2);
                  const cw = Math.max(32 / Math.max(1, uLen), w * Math.cos(ang));
                  const amp = wReal * Math.sin(ang);
                  const start = gt + (1 - 2 * gt) - leaves * cw;
                  const dAt = (j) => back + (j % 2 ? amp : 0);
                  const tAt = (j) => start + cw * j;
                  for (let i = 0; i < leaves; i++) {
                    const pA = dAt(i), pB = dAt(i + 1);
                    foldPane(tAt(i), tAt(i + 1), zA + fr, zB - fr, pA, pB,
                             'rgba(181,205,214,.42)', { raw: true, seamless: true });
                  }
                  // the hinge stiles, each square to the opening at its own depth
                  for (let j = 0; j <= leaves; j++) {
                    const d = dAt(j), t = tAt(j);
                    /* Medzi krídlami je len hrana skla s priehľadným tesnením
                       (cenník str. 88 – 89), profil je iba pri stĺpoch. */
                    const kraj = j === 0 || j === leaves;
                    const s2 = (kraj ? 22 : 5) / Math.max(1, uLen);
                    memb(Math.max(0, t - s2), t + s2, zA, zB, kraj ? d - frD : d - 5, kraj ? d + frD : d + 5,
                         kraj ? shade(sideHex, 0.04) : HRANA_SKLA, [], SHAFT);
                  }
                  return;
                }
                /* Shut, the leaves fill the bay. Run back, they all travel to
                   the same slot against the far stile and stack there, each on
                   its own track, so the opening grows from the near end.
                   The far leaf is already in that slot and does not move.

                   This used to park leaf i at `gt + (1 - 2*gt) - w*(leaves - i)`,
                   which with w = (1 - 2*gt)/leaves reduces to `gt + w*i` - the
                   leaf's own shut position. Every leaf was therefore pinned where
                   it started and only the depth offset below moved, which is why
                   the panels appeared to shuffle in place and never opened. */
                const parked = gt + (1 - 2 * gt) - w;
                /* Odsunuté krídla parkovali presne na sebe, takže osem krídel
                   splynulo do jedného panela — na obrazovke to vyzeralo, že
                   sedem z nich zmizlo, a pri veľkých rozmeroch to pôsobilo ako
                   chyba výroby. Skutočný odsuvný systém ich odstaví jedno za
                   druhým s presahom, takže z čela vidno hrebeň zvislíc a dá sa
                   spočítať, koľko ich je. Presah držíme tak, aby sa celý balík
                   zmestil do poľa aj pri dvoch krídlach aj pri desiatich. */
                const fanRoom = Math.max(0, (1 - 2 * gt) - w) / Math.max(1, leaves - 1);
                /* Odsunuté krídla dosadnú celou výškou k stĺpu na konci poľa —
                   tak ako na skutočnom odsuvnom systéme, kde balík stojí za
                   stĺpom a nie vedľa neho. Vejár s presahom ich odtláčal od
                   stĺpa a medzi balíkom a stĺpom ostávala svetlá medzera. Každé
                   krídlo je na svojej koľajnici, takže z uhla ich aj tak vidno
                   za sebou. */
                const fan = 0 * Math.min(fr * 1.8, fanRoom * 0.42);
                /* Odsunuté krídla stoja na sebe. Kreslíme ich od najvzdialenejšieho
                   k najbližšiemu, aby predné krídlo zakrylo tie za sebou — inak
                   bolo vidno hranu panela, ktorý má byť schovaný. Poloha krídla
                   sa nemení, mení sa len poradie kreslenia. */
                for (let i = leaves - 1; i >= 0; i--) {
                  const home = gt + w * i;
                  /* Krídlo, ktoré ide najďalej, končí navrchu balíka; posledné
                     stojí na svojom mieste a nehýbe sa. */
                  /* H50 podľa schémy v cenníku (str. 78): dve, pri viac krídlach
                     tri vodiace lišty, krídla odchádzajú na obe strany a balík
                     nie je hrubší než 90, resp. 140 mm. */
                  const lisy = leaves <= 4 ? 2 : 3;
                  const vlavo = leaves <= 2 ? 0 : Math.ceil(leaves / 2);
                  const poradie = i < vlavo ? i : leaves - 1 - i;
                  const lista = poradie % lisy, miesto = Math.floor(poradie / lisy);
                  const rest = !h50 ? parked - (leaves - 1 - i) * fan
                    : i < vlavo ? gt + w * miesto : gt + w * (leaves - 1 - miesto);
                  const t0 = home + (rest - home) * open, t1 = t0 + w;
                  /* Each leaf has its own track, but shut they close into one
                     plane - stepping them in depth at rest doubled every stile
                     against its neighbour, so the wall read as a run of bars of
                     uneven thickness. The tracks separate as the leaves run. */
                  /* Skutočné kovanie ukladá krídla tesne za seba. 0,85 × hĺbka
                     rámu ich rozťahovala do vejára a hrany trčali. */
                  /* Koľajnice sú v jednom profile, ktorý sedí v rovine stĺpov:
                     balík krídiel je preto sústredený okolo tej roviny, nie
                     odsadený von. Kým každé ďalšie krídlo išlo o celú hrúbku
                     ďalej, pri šiestich krídlach stál posledný rám ďaleko pred
                     stĺpom. */
                  const dOff = h50 ? ((lisy - 1) / 2 - lista) * 50 : (i - (leaves - 1) / 2) * (2 * frD + 2);
                  const p0 = back - frD + dOff, p1 = back + frD + dOff;
                  if (glazed) {
                    /* G1 (cenník str. 84 – 85): 10 mm kalené sklo bez zvislých
                       rámov, medzi krídlami iba hrana skla. Profil je hore
                       45 mm a dolu 62 mm, zámok má len krajné krídlo. */
                    const sk = (p0 + p1) / 2, hr = 5 / Math.max(1, uLen);
                    memb(t0, t0 + hr, zA + 62, zB - 45, sk - 5, sk + 5, HRANA_SKLA, [], SHAFT);
                    memb(t1 - hr, t1, zA + 62, zB - 45, sk - 5, sk + 5, HRANA_SKLA, [], SHAFT);
                    memb(t0, t1, zA, zA + 62, p0, p1, shade(sideHex, 0.04), endsX, SHAFT);
                    memb(t0, t1, zB - 45, zB, p0, p1, shade(sideHex, 0.04), endsX, SHAFT);
                    pane(t0 + hr, t1 - hr, zA + 62, zB - 45, sk, 'rgba(181,205,214,.42)', { raw: true, seamless: true });
                    if (i === 0) memb(t0 + 28 / uLen, t0 + 58 / uLen, zA + 980, zA + 1110, sk + 5, sk + 24, shade(sideHex, -0.2), [], SHAFT);
                    continue;
                  }
                  memb(t0, t0 + fr, zA, zB, p0, p1, shade(sideHex, 0.04), [], SHAFT);
                  /* Zatvorené krídla sa dotýkajú, takže pravá zvislica jedného
                     stojí tesne vedľa ľavej zvislice suseda a spolu vyzerajú ako
                     jeden hrubý stĺpik. Kým sú zatvorené, kreslíme pravú zvislicu
                     len na poslednom krídle; keď sa krídla rozídu, má ju každé. */
                  {
                    memb(t1 - fr, t1, zA, zB, p0, p1, shade(sideHex, 0.04), [], SHAFT);
                  }
                  memb(t0, t1, zA, zA + (h50 ? 50 : fr * 0.9), p0, p1, shade(sideHex, 0.04), endsX, SHAFT);
                  memb(t0, t1, zB - (h50 ? 50 : fr * 0.9), zB, p0, p1, shade(sideHex, 0.04), endsX, SHAFT);
                  const mid = (p0 + p1) / 2;
                  if (kind === 'h50l') {
                    boards(t0 + fr, t1 - fr, zA + 50, zB - 50, mid);
                  } else {
                    // "alu slat 10/50 mm": narrower course, and barely any variation
                    /* ALU lamela 10 × 50 mm s medzerou, vo farbe rámu. */
                    for (let z = zA + 50, k = 0; z + 20 < zB - 50 && k < 60; z += 66, k++) {
                      memb(t0 + fr, t1 - fr, z + 18, Math.min(zB - 50, z + 66), mid - 5, mid + 5, shade(sideHex, 0.06), [], SHAFT);
                    }
                  }
                }
              } else if (kind === 'e300') {
                /* E300 (cenník str. 90 – 91): elipsovitá zvislá lamela
                   300 × 50 mm s rozstupom 295 mm, otáča sa ručne. Kreslí sa
                   pootočená, aby bolo vidno, že nejde o plnú stenu. */
                const pole = uLen * (1 - 2 * gt), nb = Math.max(2, Math.round(pole / 295));
                const krok = pole / nb, uhol = 0.62, ca = Math.cos(uhol), sa = Math.sin(uhol), FAZ = 14;
                const lam = shade(sideHex, 0.05), smer = out < 0 ? -1 : 1;
                const obrys = Array.from({ length: FAZ }, (_, j) => {
                  const f = (j / FAZ) * 2 * Math.PI, ex = 150 * Math.cos(f), ey = 25 * Math.sin(f);
                  const nx = Math.cos(f) / 150, ny = Math.sin(f) / 25, nn = Math.hypot(nx, ny);
                  return [ex * ca - ey * sa, ex * sa + ey * ca, (nx * ca - ny * sa) / nn, (nx * sa + ny * ca) / nn];
                });
                const P = (u, v, z) => (axis === 'x' ? [u, v, z] : [v, u, z]);
                for (let i = 0; i < nb; i++) {
                  const uc = u0 + gt * uLen + krok * (i + 0.5), vc = vSpan(back, back)[0];
                  const bod = obrys.map((o) => ({ u: uc + o[0], v: vc + o[1] * smer, n: P(o[2], o[3] * smer, 0) }));
                  for (let j = 0; j < FAZ; j++) {
                    const q1 = bod[j], q2 = bod[(j + 1) % FAZ];
                    const nn = q1.n.map((x, k) => (x + q2.n[k]) / 2), ln = Math.hypot(...nn) || 1;
                    quad([P(q1.u, q1.v, zBase + 8), P(q2.u, q2.v, zBase + 8), P(q2.u, q2.v, zTop), P(q1.u, q1.v, zTop)], lam,
                         { normal: nn.map((x) => x / ln), vertexNormals: [q1.n, q2.n, q2.n, q1.n], cull: true, edge: false, seamless: true });
                  }
                }
              } else if (kind === 'l44es') {
                pane(gt, 1 - gt, zBase, zTop, back, shade(sideHex, -0.34), { raw: true });
                pane(gt, 1 - gt, zBase, zTop, back - 1, 'url(#' + meshPatternId + ')', { raw: true, bias: ON_SKIN });
              } else if (kind === 'l44alu') {
                clad(gt, 1 - gt, zBase, zTop, back, ALU_COURSE, shade(sideHex, 0.12));
              } else if (KV_MAT[kind]) {
                /* The perimeter profiles cover their own strip of the opening.
                   Starting the slat field below the bottom profile and ending
                   it above the top profile keeps every visible Koverta slat
                   whole. Previously both profiles masked part of an end slat,
                   which read as one half at the bottom and another at the top. */
                slats(gt, 1 - gt, zBase + gw, zTop - gw, back, KV_MAT[kind]);
              } else if (kind === 'fw25') {
                boards(gt, 1 - gt, zBase, zTop, back);
              } else {
                /* FI30: vodorovné drážky po 50 mm striedavo jemné a výrazné,
                   škára medzi panelmi po 1 000 mm — rovnako ako na boxe. */
                const fi = shade(sideHex, 0.06), tien = shade(sideHex, -0.34);
                pane(gt, 1 - gt, zBase, zTop, back, fi);
                for (let z = zBase + 50, k = 1; z < zTop - 12; z += 50, k++) {
                  const s1 = k % 20 === 0 ? 9 : k % 2 ? 2 : 4;
                  pane(gt, 1 - gt, z, z + s1, back - 1, tien, { bias: ON_SKIN });
                }
              }
            });
            layer = wallBase;
          };
          ['rear', 'left', 'right', 'front'].forEach(infill);

          /* Rear storage box: catalogue-like 80 × 50 perimeter members, broad
             infill modules and a real framed door opening. The box closes to the
             underside of the roof instead of reading as a solid cube. */
          if (panelRoof && state.box && state.box.on) {
            const bp = boxPrice();
            if (bp) {
              const bw = Math.min(bp.w, W), bd = Math.min(bp.d, L);
              /* The roof deck hangs a clearance below the top of the rim, so a box
                 that stops at H leaves a slot between its head and the underside
                 of the roof - daylight along the whole top of the store. It closes
                 to the deck instead. Where the fall is shown the deck slopes, so
                 the head is taken to the high end and the few centimetres of
                 overshoot at the low end disappear inside the roof. */
              const bodyTop = H + Math.round(beam * 0.20) + (fallShown ? fall : 0);
              const frameX = Math.min(80, Math.round(post * 0.58));
              const frameY = Math.min(50, Math.round(post * 0.42));
              const inset = Math.round(frameY * 0.42);
              const skin = boxFillColor().hex;
              const wood = state.box.fin === 'wood';
              const panelHex = wood ? LARCH : skin;
              /* Podľa fotiek realizácií Soltec (Trenčín SL240 s boxom, box pri
                 pergole): ISO panel leží naležato medzi stĺpmi, drážky má po
                 50 mm striedavo výrazné a jemné, po výške 1 000 mm je škára
                 medzi panelmi a pri stĺpe úzka lišta. Drevo sú smrekovcové
                 laty s medzerou. */
              const DRAZKA = 50, PANEL_VYSKA = 1000;
              const LISTA = 26, POLE_MAX = 3500;
              const roh = Math.min(120, post);
              const PANEL_MODULE = 6000;

              const fitX = (x, dx) => Math.min(Math.max(x - dx / 2, 0), Math.max(0, bd - dx));
              const fitY = (y, dy) => Math.min(Math.max(y - dy / 2, 0), Math.max(0, bw - dy));
              /* A member lying on one of the box walls has to sort with that
                 wall, not against the whole box: the walls are single long quads
                 and their centroids sit far from the member, so without this a
                 rail on the far wall punches through the near one. */
              const faceBias = (n) => (facing(n) > 0 ? 900 : -900);
              const boxPost = (x, y, bias) => {
                boxFaces(fitX(x, roh), fitY(y, roh), 0, roh, roh, bodyTop, frame, ['+z', '-z'], SHAFT, bias || 0);
              };
              const fillFace = (pts, normal, kind = state.box.fin) => {
                const at=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f);
                const solid=(q,depth,color,pattern=false)=>{
                  const back=q.map(p=>p.map((v,i)=>v-normal[i]*depth));
                  quad(q,pattern ? `url(#${meshPatternId})` : color,{normal,edge:false,cull:true});
                  quad(back.slice().reverse(),color,{normal:normal.map(v=>-v),edge:false,cull:true});
                  for(let i=0;i<4;i++){
                    const j=(i+1)%4, side=[q[i],q[j],back[j],back[i]];
                    quad(side,color,{normal:faceNormal(side),edge:false,cull:false});
                  }
                };
                if(kind==='wood'||kind==='l44alu'){
                  const z0=pts[0][2],z1=pts[3][2],pitch=kind==='wood'?85:115;
                  for(let z=z0,k=0;z<z1;z+=pitch,k++){
                    const top=Math.min(z1,z+(kind==='wood'?65:46));
                    const q=[[pts[0][0],pts[0][1],z],[pts[1][0],pts[1][1],z],
                      [pts[1][0],pts[1][1],top],[pts[0][0],pts[0][1],top]];
                    solid(q,kind==='wood'?24:35,kind==='wood'?boardTone(k,'#d1af86'):skin);
                  }
                  return;
                }
                if(kind==='iso'){
                  const z0=pts[0][2],z1=pts[3][2];
                  const pas=(a,b,hlbka)=>pts.map((p,i)=>[p[0]-normal[0]*hlbka,p[1]-normal[1]*hlbka,i<2?a:b]);
                  /* Jadro drží drážky nepriehľadné, lamely panelu ležia na ňom.
                     Hrana výraznej drážky chytá svetlo, jemná je len tieň. */
                  solid(pas(z0,z1,4),26,shade(skin,-0.34));
                  for(let z=z0,k=0;z<z1-1;z+=DRAZKA,k++){
                    const skara=!k?0:(k*DRAZKA)%PANEL_VYSKA===0?9:k%2?2:4;
                    quad(pas(z+skara,Math.min(z1,z+DRAZKA),0),skin,{normal,edge:false,cull:true});
                    if(k&&k%2===0) quad(pas(z+skara,Math.min(z1,z+skara+4),-1),shade(skin,0.20),{normal,edge:false,cull:true});
                  }
                  return;
                }
                const run=Math.hypot(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1]);
                const count=Math.max(1,Math.ceil(run/PANEL_MODULE)),gap=1.2/Math.max(1,run);
                for(let i=0;i<count;i++){
                  const a=i/count+(i?gap:0),b=(i+1)/count;
                  solid([at(pts[0],pts[1],a),at(pts[0],pts[1],b),at(pts[3],pts[2],b),at(pts[3],pts[2],a)],
                    kind==='l44es'?3:30,kind==='l44es'?skin:panelHex,kind==='l44es');
                }
              };

              /* Rohy majú rovnaký stĺp ako konštrukcia a výplň sadá medzi ne. */
              boxPost(0,0); boxPost(0,bw); boxPost(bd,0); boxPost(bd,bw);
              boxFaces(0, 0, bodyTop - frameY, bd, frameY, frameY, frame, [], SHAFT);
              boxFaces(0, bw - frameY, bodyTop - frameY, bd, frameY, frameY, frame, [], SHAFT);
              boxFaces(0, 0, bodyTop - frameY, frameY, bw, frameY, frame, [], SHAFT);
              boxFaces(bd - frameY, 0, bodyTop - frameY, frameY, bw, frameY, frame, [], SHAFT);

              /* "Integrirana ena vrata" - one door, and both + lopa drawings put
                 it in the outward flank, not in the wall facing the covered bay.
                 The cladding runs on across the leaf. The carport catalogue
                 (2024, p. 32) hangs the leaf on a post of the box and opens it
                 outwards, and so do the photographs.
                 Where the box runs the full width both flanks are outward, so
                 the door takes the one the views actually look at; where the box
                 is narrower than the structure, the outward flank is the one
                 flush with the edge. A wall on that flank moves it to the other.
                 'rear' is the y = 0 flank, 'front' the y = bw one. */
              const walled = placementWalls();
              /* It goes in the longest outward face. On a deep box that is a
                 flank, which is where the F + lopa drawings show it; on a shallow
                 full-width one it is the end wall, which is where the SL side-box
                 sheet shows it. */
              const inFlank = bd >= bw;
              const doorRun = inFlank ? bd : bw;
              const doorWidth = Math.min(1000, Math.max(820, doorRun * 0.26));
              /* Krídlo visí na rohovom stĺpe a ide až pod nosník. */
              const doorPole = doorRun / Math.max(1, Math.ceil(doorRun / POLE_MAX));
              const d0 = roh;
              const d1 = Math.min(d0 + doorWidth, doorPole - roh - 60);
              const doorH = bodyTop - frameY;
              const far = inFlank && (bw >= W - 1 ? walled.indexOf('front') < 0 : walled.indexOf('rear') > -1);
              const von = inFlank ? [0, far ? 1 : -1, 0] : [-1, 0, 0];

              /* Jedna stena boxu: polia výplne medzi stĺpmi, pri dĺžke nad
                 3,5 m s jedným medzistĺpom, pri každom stĺpe úzka lišta. */
              const stena = (dlzka, bod, normal, opacne) => {
                const poli = Math.max(1, Math.ceil(dlzka / POLE_MAX));
                for (let i = 0; i < poli; i++) {
                  const a = (dlzka * i) / poli + (i ? roh / 2 : roh), b = (dlzka * (i + 1)) / poli - (i < poli - 1 ? roh / 2 : roh);
                  if (b - a < 40) continue;
                  const plocha = (p, q, dnu, z0, z1) => {
                    const A = bod(opacne ? q : p, dnu), B = bod(opacne ? p : q, dnu);
                    return [[A[0], A[1], z0], [B[0], B[1], z0], [B[0], B[1], z1], [A[0], A[1], z1]];
                  };
                  const vrch = bodyTop - frameY;
                  /* Drevené laty sú v škáre dverí naozaj prerezané. */
                  if (wood && !i && normal.every((v, n) => v === von[n])) {
                    fillFace(plocha(a, d1 - 3, inset, 20, vrch), normal);
                    fillFace(plocha(d1 + 3, b, inset, 20, vrch), normal);
                  } else fillFace(plocha(a, b, inset, 20, vrch), normal);
                  if (!wood) quad(plocha(a, a + LISTA, inset - 5, 20, vrch), shade(skin, 0.05), { normal, edge: false, cull: true });
                  if (!wood) quad(plocha(b - LISTA, b, inset - 5, 20, vrch), shade(skin, 0.05), { normal, edge: false, cull: true });
                  if (i) {
                    const s = bod((dlzka * i) / poli, roh / 2);
                    boxPost(s[0], s[1], faceBias(normal));
                  }
                }
              };
              stena(bw, (s, d) => [d, s], [-1, 0, 0], false);
              stena(bw, (s, d) => [bd - d, s], [1, 0, 0], false);
              stena(bd, (s, d) => [s, d], [0, -1, 0], false);
              stena(bd, (s, d) => [s, bw - d], [0, 1, 0], true);

              /* Dvere sú v rovine steny: na ISO paneli len tenká škára, na
                 dreve prerezané laty a za nimi oceľový stĺpik krídla. Kľučka je
                 strieborná so zámkom, pánty na stĺpe sú tmavé (fotky boxov
                 z Trenčína a dreveného boxu z Drive). */
              const kluckaZ = 1000, KOV = '#c3c7c9', skaraHex = shade(skin, -0.6);
              /* s = poloha po stene, hr = o koľko diel vystupuje pred výplň */
              const naDvere = (s0, s1, z0, z1, hr, hrubka, hex) => {
                const p = inset - hr;
                if (!inFlank) boxFaces(p, s0, z0, hrubka, s1 - s0, z1 - z0, hex, [], SHAFT, faceBias(von));
                else boxFaces(s0, far ? bw - p - hrubka : p, z0, s1 - s0, hrubka, z1 - z0, hex, [], SHAFT, faceBias(von));
              };
              if (wood) naDvere(d1 - 30, d1 + 30, 20, doorH, -26, 30, shade(skin, -0.2));
              else {
                naDvere(d0 + LISTA, d0 + LISTA + 6, 20, doorH, 3, 3, skaraHex);
                naDvere(d1 - 3, d1 + 3, 20, doorH, 3, 3, skaraHex);
              }
              [0.09, 0.27, 0.73, 0.91].forEach((v) => naDvere(d0 - 6, d0 + 14, doorH * v - 45, doorH * v + 45, 14, 14, shade(skin, -0.35)));
              naDvere(d1 - 70, d1 - 34, kluckaZ - 105, kluckaZ + 40, 8, 8, KOV);
              naDvere(d1 - 172, d1 - 42, kluckaZ - 10, kluckaZ + 10, 52, 16, KOV);
              naDvere(d1 - 62, d1 - 42, kluckaZ - 9, kluckaZ + 9, 52, 48, KOV);
              naDvere(d1 - 58, d1 - 46, kluckaZ - 84, kluckaZ - 60, 11, 4, '#3b3f41');

            }
          }
          // roof
          const bz = H;
          layer = fromAbove ? ROOF_LAYER : -ROOF_LAYER;
          const roofBase = layer;
          const nearSide = (n) => { layer = roofBase + (facing(n) > 0 ? UNDER_SIDE : -UNDER_SIDE); };

          /* Obvodové profily sú v skutočnosti rezané na pokos, nie na zraz.
             Dva zrazené hranoly sa v rohu prekrývajú po celej dĺžke styku a ich
             koplanárne horné plochy sa musia navzájom zoradiť — a práve tam
             presvital vlas pozadia, takže to vyzeralo, že profil zmizol. Štyri
             lichobežníky vyplnia prstenec presne: niet čo zoraďovať a niet kade
             presvitať, a horná hrana ide jedným ťahom od rohu k rohu. */
          /* Rám má zvonku a zhora lemovací plech vo farbe konštrukcie, ale
             zospodu a zvnútra ostáva pozinkovaný profil. Na fotkách realizácií
             Koverta je to zreteľné: atika je v RAL odtieni, podhľad rámu aj
             priečne väznice sú strieborné. Soltec je hliník naskrz jednej
             farby, takže bez `soffitHex` sa nič nemení. */
          const mitreRing = (x0, y0, x1, y1, z, t, d, hex, zAt, soffitHex) => {
            const ix0 = x0 + t, iy0 = y0 + t, ix1 = x1 - t, iy1 = y1 - t;
            if (ix1 <= ix0 || iy1 <= iy0) {          // profil vypĺňa celú plochu
              boxFaces(x0, y0, z, x1 - x0, y1 - y0, d, hex, [], SHAFT);
              return;
            }
            /* Modely s priznaným spádom majú hornú rovinu šikmú, takže výška
               nie je číslo, ale funkcia polohy pozdĺž dĺžky. */
            const T = zAt || (() => z + d);
            const B = (x) => T(x) - d;
            const spodok = soffitHex || hex;
            const cap = (pts, n) => quad(pts, n[2] > 0 ? hex : spodok, { normal: n, cull: true });
            /* Vonkajšie líce je to, ktoré leží na obryse rámu; vnútorné sedí
               o hrúbku profilu ďalej a lemovanie naň nesiaha. */
            const web = (pts, n) => {
              const px = pts[0][0], py = pts[0][1];
              const vonku = px === x0 || px === x1 || py === y0 || py === y1;
              quad(pts, vonku ? hex : spodok, { normal: n, cull: true, arris: false });
            };
            // predný profil, y od y0 po iy0
            nearSide([0, -1, 0]);
            cap([[x0,y0,T(x0)],[x1,y0,T(x1)],[ix1,iy0,T(ix1)],[ix0,iy0,T(ix0)]], [0,0,1]);
            cap([[x0,y0,B(x0)],[ix0,iy0,B(ix0)],[ix1,iy0,B(ix1)],[x1,y0,B(x1)]], [0,0,-1]);
            web([[x0,y0,B(x0)],[x1,y0,B(x1)],[x1,y0,T(x1)],[x0,y0,T(x0)]], [0,-1,0]);
            web([[ix0,iy0,B(ix0)],[ix0,iy0,T(ix0)],[ix1,iy0,T(ix1)],[ix1,iy0,B(ix1)]], [0,1,0]);
            // zadný profil, y od iy1 po y1
            nearSide([0, 1, 0]);
            cap([[x0,y1,T(x0)],[ix0,iy1,T(ix0)],[ix1,iy1,T(ix1)],[x1,y1,T(x1)]], [0,0,1]);
            cap([[x0,y1,B(x0)],[x1,y1,B(x1)],[ix1,iy1,B(ix1)],[ix0,iy1,B(ix0)]], [0,0,-1]);
            web([[x0,y1,B(x0)],[x0,y1,T(x0)],[x1,y1,T(x1)],[x1,y1,B(x1)]], [0,1,0]);
            web([[ix0,iy1,B(ix0)],[ix1,iy1,B(ix1)],[ix1,iy1,T(ix1)],[ix0,iy1,T(ix0)]], [0,-1,0]);
            // ľavý profil, x od x0 po ix0
            nearSide([-1, 0, 0]);
            cap([[x0,y0,T(x0)],[ix0,iy0,T(ix0)],[ix0,iy1,T(ix0)],[x0,y1,T(x0)]], [0,0,1]);
            cap([[x0,y0,B(x0)],[x0,y1,B(x0)],[ix0,iy1,B(ix0)],[ix0,iy0,B(ix0)]], [0,0,-1]);
            web([[x0,y0,B(x0)],[x0,y0,T(x0)],[x0,y1,T(x0)],[x0,y1,B(x0)]], [-1,0,0]);
            web([[ix0,iy0,B(ix0)],[ix0,iy1,B(ix0)],[ix0,iy1,T(ix0)],[ix0,iy0,T(ix0)]], [1,0,0]);
            // pravý profil, x od ix1 po x1
            nearSide([1, 0, 0]);
            cap([[x1,y0,T(x1)],[x1,y1,T(x1)],[ix1,iy1,T(ix1)],[ix1,iy0,T(ix1)]], [0,0,1]);
            cap([[x1,y0,B(x1)],[ix1,iy0,B(ix1)],[ix1,iy1,B(ix1)],[x1,y1,B(x1)]], [0,0,-1]);
            web([[x1,y0,B(x1)],[x1,y1,B(x1)],[x1,y1,T(x1)],[x1,y0,T(x1)]], [1,0,0]);
            web([[ix1,iy0,B(ix1)],[ix1,iy0,T(ix1)],[ix1,iy1,T(ix1)],[ix1,iy1,B(ix1)]], [-1,0,0]);
          };
          /* ==================================================== strecha Koverta
             Nižšie sú historické referenčné rozmery z archivovaných Expivi
             mesh podkladov. Nie sú univerzálnou špecifikáciou pre všetky
             katalógové varianty; presné aktívne scény majú prednosť:

               lemovací plech   240 mm dovnútra × 254 mm nadol, plech ~1,5 mm,
                                dole zahnutý späť o 16 mm — otočené L
               obvodový rám     C profil 74 × 220 mm, pozink
               väznice          dva C profily 58 × 180 mm chrbtami k sebe
               trapéz           výška vlny 36 mm, krycia šírka 1 072 mm

             Lemovanie je samostatný diel, nie plášť rámu: stojí o kus vedľa
             neho a preto medzi tmavým lemovaním a strieborným rámom vidno
             škáru. Na odkvapovej strane stojí ešte ďalej, aby sa zaň zmestil
             žľab — inde je odsadenie rovnaké. */
          const drawKovertaRoof = () => {
            /* Historický referenčný mesh z katalógu 13670, „Pristresok
               4.0 x 6.0". Je to variantná mesh rodina, nie dôkaz jednej
               aktívnej skladby pre celý katalóg. Presné aktívne osi a prierezy
               pre 7000 × 5200 a 7000 × 6000 prepisuje kvBySize. Model má hore
               Z, v pôdoryse 4 000 ×
               6 000 mm; tu je hĺbka na osi x a šírka na osi y, odkvapová
               hrana na x = L. Odmerané (v mm od vonkajšieho obrysu):

                 lemovanie          výška 260, čelá 190 hlboké, boky 240
                                    čelné kusy idú cez bočné, presne v rohu
                 obvodový C rám     74 × 220, líce 18 mm pod bokom lemovania,
                                    15 mm od zadného čela a 159 od odkvapového
                 väznice            3 dvojice C 58 × 180 chrbtami k sebe,
                                    v osiach 1 490 / 2 928 / 4 366 od zadku
                 trapéz             36 vysoký, krycia šírka 1 072, presah 254
                 stĺp               150 × 150, výška 2 398
                 stena              lamely 20 × 100, rozteč 140, líce 15 dnu

               Odkvapová strana má 159 mm previsu za rámom — a práve v tej
               kapse, hore pod lemovaním, visí žľab. Preto ho zboku nevidno
               a spod strechy len trochu. */
            const REF = kvRoofRef();
            const LEM_CELO = REF.lemCelo || 190, LEM_BOK = REF.lemBok || 240;
            /* Preserve measured fascia reach/height. The 1.5 mm fold is a
               visual sheet gauge, not a manufacturer-certified dimension. */
            const LEM_H = REF.lemH || 260, LEM_T = 1.5, LEM_LIP = 16;
            /* Renderer overlap inside the already concealed fascia pocket.
               It does not alter the measured exterior flashing envelope. */
            const LEM_COVER = 0;
            /* Horné rameno lemovania je tenký plech, ktorý leží na hrebeňoch
               trapézu. Jeho spodné líce musí byť pod vrchom plechu, inak
               medzi nimi ostane škára a pri plochom pohľade cez ňu presvitá
               podhľad — presne ten svetlý pruh pozdĺž hrany. */
            /* Horné rameno je skutočný tenký lemovací plech. Pri hrúbke 6 mm
               geometricky pretínalo vrchol 36 mm trapézu; BSP potom na
               styku občas vytiahol zelený/testovací pixel cez čistý povrch
               lemovania. Referenčný export uvádza približne 1,5 mm plech,
               preto rameno končí tesne nad hrebeňom bez prieniku telies. */
            const LEM_ARM = 1.5;
            const RAM_W = REF.ramW || 74, RAM_H = REF.ramH || 220;
            const RAM_BOK = REF.ramBok || 18;        // odsadenie rámu od boku
            const RAM_ZAD = REF.ramZad || 15;        // od zadného čela
            const RAM_ODK = REF.ramOdkvap || 159;    // od odkvapového čela
            const VAZ_W = REF.vazW || 58, VAZ_H = REF.vazH || 180;
            const TRAP_H = REF.trapH || 36, TRAP_KRYT = REF.trapKryt || 1072;
            const TRAP_ZAD = REF.trapZad || 15, TRAP_ODK = REF.trapOdkvap || 85;
            /* Oceľ C profilov je o kúsok tmavšia než podhľad trapézu, aby sa
               ich tvar — pásnica, stojina, otvorený žľab v boku — dal zdola
               prečítať. Kým mali obe presne ten istý tón, splynuli a z
               podhľadu ostal jeden plochý obdĺžnik. Odtieň je chladná kovová
               strieborná; teplá sivá z pozinku robila plast. */
            const zinok = shade(model().rimSoffitHex ? '#c6c9ca' : '#c2c7cb', -0.26);
            const zBot = H, zTop = zBot + LEM_H;
            /* Obvodový rám začína 2 mm nad spodkom lemovania. Kým mali obe
               spodné líca tú istú rovinu, triedil ich BSP ako splynuté a rám
               sa kreslil až po lemovaní, takže na spodnej hrane strechy z neho
               vykukol pruh. Lemovanie sa naozaj pod rám zahýba, takže tie
               2 mm tam patria. */
            const ramBot = zBot + 2, ramTop = ramBot + RAM_H;
            const kvAccessoryGeometry = {
              assembly: { xMin: 0, xMax: L, yMin: 0, yMax: W, zMin: 0, zMax: zTop },
              /* Dokiaľ siaha lemovanie po trapéze. Voda po ňom netečie — mizne
                 pod ním do žľabu — takže film na streche musí skončiť tu a nie
                 až na odkvapovej hrane. */
              fascia: { eave: LEM_CELO, side: LEM_BOK, zTop, zBottom: zBot },
              insulation: null,
              led: { enabled: false, runs: [] },
              gutter: null,
              downpipe: null
            };
            lastKvAccessoryGeometry = kvAccessoryGeometry;
            /* Plech leží NA hornej pásnici rámu a väzníc, nie v nich. Kým
               bol jeho podhľad o 9 mm nižšie než horná pásnica, prerážali
               väznice a rám cez strechu — zhora z toho boli tie svetlé čiary
               krížom cez vlnu. Odmerané v kompletnej scéne 14069: rám a
               väznice končia 220 mm nad spodkom rámu, plech začína 223 a
               končí 259, lemovanie 260. Plech je teda vždy pod ramenom
               lemovania a nemá kadiaľ presvitať. */
            /* Plech dosadá priamo na hornú pásnicu. Odmeraných 223 mm proti
               220 je v modeli Expivi trojmilimetrová vôľa a pri pohľade zhora
               sa cez ňu na spoji dielov pozeralo popod plech — vyzeralo to
               ako tenká svetlá čiara cez celú strechu. */
            const trapBot = ramTop, trapTop = trapBot + TRAP_H;

            /* --- lemovanie. Štyri kusy: dva bočné cez celú hĺbku a čelné cez
               celú šírku. Čelné ležia na bočných, takže presah je presne ten
               roh a spredu ho vidieť nie je. Profil je otočené L: zvislé
               rameno na obryse, horné rameno dovnútra a dole krátky zahyb. */
            const lemL = (axis, outer, dir, a, b, sirka) => {
              const put = (u0, u1, z, dz, seamlessTop) => {
                if (axis === 'x') boxFaces(Math.min(u0, u1), a, z, Math.abs(u1 - u0), b - a, dz, frame, [], SHAFT, 0, seamlessTop, true, 'fascia');
                else boxFaces(a, Math.min(u0, u1), z, b - a, Math.abs(u1 - u0), dz, frame, [], SHAFT, 0, seamlessTop, true, 'fascia');
              };
              /* Lemovanie nesiaha pod rám. Začínalo na `zBot`, teda 2 mm pod
                 spodnou pásnicou, a tie dva milimetre boli zdola vidieť ako
                 tmavá linka po celom obvode. Začína preto na spodku rámu
                 a hore končí tam, kde končilo. */
              /* Pol milimetra pod rám: v jednej rovine so spodnou pásnicou sa
                 hrany bili a nad stĺpmi z nich svietili svetlé prúžky. */
              put(outer, outer + LEM_T * dir, ramBot - 0.6, zTop - ramBot + 0.6);          // zvislé rameno
              /* Native SVG QA showed the failing pixel centre inside this
                 measured fascia surface while antialiasing still blended the
                 adjacent green roof into the pixel. Crisp rasterisation applies
                 only to the +Z face; no world-space geometry is enlarged. */
              /* The roof shell begins at the concealed inner edge of this
                 continuous top arm. Its underside stays 0.5 mm above the
                 corrugation crowns, so no roof facet is cut and the flashing
                 owns the complete top sight line. */
              put(outer, outer + (sirka + LEM_COVER) * dir, zTop - LEM_ARM + (axis === 'x' ? LEM_ARM : 0), LEM_ARM, true);  // horné rameno
              /* The single closure plane is emitted with the roof materials
                 after they are resolved below. A box here adds two redundant
                 side faces which alternately win against every corrugation. */
            };
            /* Čelné kusy idú cez celú šírku a bočné sa pod ne zatiahnu. Kým
               išli oba cez celý rozmer, mali v rohu dve líca presne na sebe a
               na hrane z toho bol zub. */
            lemL('y', 0, 1, LEM_T, L - LEM_T, LEM_BOK);      // bočné, medzi čelami
            lemL('y', W, -1, LEM_T, L - LEM_T, LEM_BOK);
            lemL('x', 0, 1, 0, W, LEM_CELO);                 // čelné, cez celú šírku
            lemL('x', L, -1, 0, W, LEM_CELO);

            /* Rohové zahyby von tu boli preto, aby bol roh „čitateľný" —
               dvadsaťosem milimetrov dlhý plech nalepený zvonka na lemovanie,
               o poldruha milimetra pred jeho lícom. Vlastný komentár k nim
               priznával, že dĺžka je výtvarná úvaha, nie výrobný rozmer,
               a v odmeranom modeli taký diel nie je. Na modeli z nich bol vo
               všetkých štyroch rohoch zvislý antracitový schod cez celú výšku
               lemovania. Roh drží aj bez nich: čelné kusy idú cez celú šírku
               a bočné sa pod ne zatiahnu, takže spoj je presne v hrane.
               */

            /* --- obvodový rám. Jeden C profil 74 × 220, nie dvojica —
               v kompletnej scéne 14069 sú na každej strane presne dva kusy
               (74 × 5 820 po bokoch a 6 964 × 74 na čelách) a stĺp je od nich
               hrubší, takže spod rámu dovnútra vyčnieva. Vonkajšie
               líce rámu je 18 mm za lícom lemovania. Čelá sú zatiahnuté 15 mm
               od zadku a 159 od odkvapu — v tej kapse visí žľab. */
            const RAM_PAR = RAM_W;                         // hrúbka profilu rámu
            /* Vonkajšie líce rámu je odmeraných 18 mm za lícom lemovania,
               teda o 3 mm za jeho zvislým ramenom. Kým rám dosadal presne na
               rameno, mali obe roviny tú istú polohu, BSP ich rozdelil na
               spoločnej rovine a rám cez lemovanie presvital ako vlások. */
            const RAM_VSUN = Number(REF.ramBok) || 18;     // za zvislým ramenom lemovania
            const rx1 = L - RAM_ODK, rx0 = RAM_ZAD + RAM_PAR;
            const ry0 = RAM_VSUN + RAM_PAR, ry1 = W - RAM_VSUN - RAM_PAR;
            const fl = 10, web = 5;
            /* Všetky pozinkované diely majú jednu a tú istú farbu — obvodový
               rám, väznice, uholníky aj skrutky sú z toho istého plechu.
               Rozdiel medzi lícami robí svetlo (litFill podľa normály), nie
               farbenie. Inú farbu smie mať len podhľad trapézu, lebo to je
               iný materiál. */
            const C_WEB = zinok, C_HORE = zinok, C_DOLE = zinok, C_DUTINA = zinok;
            /* --- C profil ako skutočný prierez -------------------------
               Kým sa profil skladal zo štyroch kvádrov, vyzeral z každého
               uhla ako plná doska — nebolo na ňom vidieť ani pásnicu, ani
               stojinu, ani zahyb. Kreslí sa preto zo svojho rezu: dvojica C
               chrbtami k sebe je jeden uzavretý profil s dvomi žľabmi po
               stranách, hornou a spodnou pásnicou cez celú šírku a zahybmi na
               koncoch pásnic. Spodok tak ostáva čistý (bez škáry v strede,
               ako to má obvodový rám) a v boku je vidieť otvorený žľab.

               Rez sa zadáva v rovine kolmej na beh: `a` je naprieč profilom,
               `z` je výška. Stena sa vytiahne po behu, čelá sa poskladajú z
               obdĺžnikov — nekonvexný polygon by maliarske delenie rozbilo. */
            const C_LIP = 18;                      // zahyb na konci pásnice
            const cRez = (par, vys, hr, single) => {
              const m = par / 2, t = hr, lip = Math.min(C_LIP, vys / 2 - t - 1);
              if (single) {
                const outline = [
                  [0, 0], [par, 0], [par, t + lip], [par - t, t + lip],
                  [par - t, t], [t, t], [t, vys - t], [par - t, vys - t],
                  [par - t, vys - t - lip], [par, vys - t - lip], [par, vys], [0, vys]
                ];
                return single > 0 ? outline : outline.map(([a, z]) => [par - a, z]).reverse();
              }
              return [
                [0, 0], [par, 0], [par, t + lip], [par - t, t + lip], [par - t, t],
                [m + t, t], [m + t, vys - t], [par - t, vys - t],
                [par - t, vys - t - lip], [par, vys - t - lip], [par, vys], [0, vys],
                [0, vys - t - lip], [t, vys - t - lip], [t, vys - t],
                [m - t, vys - t], [m - t, t], [t, t], [t, t + lip], [0, t + lip]
              ];
            };
            const cCela = (par, vys, hr, single) => {
              const m = par / 2, t = hr, lip = Math.min(C_LIP, vys / 2 - t - 1);
              if (single) {
                const rectangles = [[0, 0, par, t], [0, vys - t, par, t],
                  [0, t, t, vys - 2 * t], [par - t, t, t, lip], [par - t, vys - t - lip, t, lip]];
                return single > 0 ? rectangles : rectangles.map(([a, z, w, h]) => [par - a - w, z, w, h]);
              }
              return [
                [0, 0, par, t], [0, vys - t, par, t], [m - t, t, 2 * t, vys - 2 * t],
                [0, t, t, lip], [par - t, t, t, lip],
                [0, vys - t - lip, t, lip], [par - t, vys - t - lip, t, lip]
              ];
            };
            /* axis 'x': profil má rez naprieč X a beží po Y. axis 'y': rez
               naprieč Y, beh po X. `a0` je začiatok rezu naprieč, `z0` spodok,
               `u0..u1` beh. */
            const cProfil = (axis, a0, par, z0, vys, u0, u1, hex, hrubka, spara, podStrechou, single) => {
              const t = hrubka || 6;
              const rez = cRez(par, vys, t, single);
              const P = (a, z, u) => (axis === 'x' ? [a0 + a, u, z0 + z] : [u, a0 + a, z0 + z]);
              /* Zvislé líca profilu sa pri pohľade zhora nekreslia. Sú celé
                 pod plechom strechy a spoza lemovania ich vidieť nemôže —
                 maliarske triedenie to ale nevie: rovina takého líca rozdelí
                 veľkú plochu strechy na dva kusy a samo sa kreslí medzi ne,
                 takže mu na spoji vykukol pixel a cez celú strechu z toho
                 bola tenká svetlá čiara. */
              const bokom = true;
              for (let i = 0; i < rez.length; i++) {
                const A = rez[i], B = rez[(i + 1) % rez.length];
                let da = B[0] - A[0], dz = B[1] - A[1];
                const dl = Math.hypot(da, dz) || 1; da /= dl; dz /= dl;
                const n = axis === 'x' ? [dz, 0, -da] : [0, dz, -da];
      /* The exterior web of both side perimeter C-rails sits 18 mm
         behind the opaque side fascia. It is permanently occluded in
         the real assembly, so do not emit that invisible zinc plane:
         keeping it in BSP made it leak through fascia split edges. */

                if (!bokom && Math.abs(n[2]) < 0.4) continue;
                /* The upper C-profile flange is permanently covered by the sheet.
                   Do not emit its +Z face: at the corrugation valleys it is exactly
                   coplanar with trapLowerZ and only adds a BSP splitting plane. */
                // Keep the upper flange: corrugation valleys only touch its crests.
                quad([P(A[0], A[1], u0), P(B[0], B[1], u0), P(B[0], B[1], u1), P(A[0], A[1], u1)],
                     hex, { normal: n, material: 'zinc', cull: true, arris: false, edge: false, seamless: true });
              }
              (bokom ? cCela(par, vys, t, single) : []).forEach((r) => {
                const [ca, cz, cw, ch] = r;
                [[u0, -1], [u1, 1]].forEach((e) => {
                  const pts = [P(ca, cz, e[0]), P(ca + cw, cz, e[0]), P(ca + cw, cz + ch, e[0]), P(ca, cz + ch, e[0])];
                  quad(e[1] > 0 ? pts : pts.slice().reverse(), hex,
                       { normal: axis === 'x' ? [0, e[1], 0] : [e[1], 0, 0], material: 'zinc', cull: true, arris: false, edge: false, seamless: true });
                });
              });
              if (!single) {
                const count = Math.max(1, Math.round((u1 - u0) / 1000));
                for (let k = 0; k <= count; k++) {
                  const u = u0 + 65 + (u1 - u0 - 130) * k / count;
                  for (const sign of [-1, 1]) for (const z of [24, vys - 24]) {
                    const q = P(par / 2 + sign * t, z, u);
                    skrutkuj(q[0], q[1], q[2], axis, hex, 7, sign, 4);
                  }
                }
              }
              /* Škáru medzi dvojicou profilov má zdola vidieť len väznica —
                 obvodový rám má spodok čistý. */
              if (spara) {
                const m = par / 2, sw = 3;
                const q = [P(m - sw, 0, u0), P(m + sw, 0, u0), P(m + sw, 0, u1), P(m - sw, 0, u1)];
                quad(q, 'rgba(10,12,14,.16)', { normal: [0, 0, -1], raw: true, edge: false, fit: false });
              }
            };
            /* Bočný rám končí 2 mm pred lícom čelného — kým jeho čelo dosadalo
               presne na vnútorné líce zvislého ramena lemovania, ležali obe
               roviny na sebe a čelo profilu cez lemovanie presvitalo ako
               svetlá zvislá čiara v rohu. */
            cProfil('y', RAM_VSUN, RAM_PAR, ramBot, RAM_H, RAM_ZAD + 2, rx1 - 2, C_WEB, 0, false, true, 1);
            cProfil('y', W - RAM_VSUN - RAM_PAR, RAM_PAR, ramBot, RAM_H, RAM_ZAD + 2, rx1 - 2, C_WEB, 0, false, true, -1);
            cProfil('x', RAM_ZAD, RAM_PAR, ramBot, RAM_H, ry0, ry1, C_WEB, 0, false, true, 1);
            cProfil('x', rx1 - RAM_PAR, RAM_PAR, ramBot, RAM_H, ry0, ry1, C_WEB, 0, false, true, -1);

            /* Uzáver medzi lemovaním a rámom.
             *
             * Vonkajšie líce rámu je odmeraných 18 mm za lícom lemovania, ale
             * samotné lemovanie má v modeli hrúbku poldruha milimetra. Medzi
             * nimi tak ostávala škára široká 16,5 mm a otvorená cez celú výšku
             * rámu. Zvonku ju nevidno, zvnútra áno: pozeralo sa cez ňu na
             * vnútorné líce lemovania, teda na antracit, a v rohu sa dve také
             * škáry stretli priamo za rohovým uholníkom. Majiteľ hovorí, že
             * zvnútra tam má byť C profil a antracit až hore nad ním.
             *
             * Škáru preto zatvára pás vo farbe pozinku — to, čím v skutočnosti
             * je: profil dosadá na lemovanie, nevisí od neho 16 mm ďaleko.
             * Odmerané diely sa nehýbu, pribúda len to, čo medzi nimi je.
             *
             * Odkvapové čelo sa nezatvára: tam je rám zatiahnutý 159 mm dnu
             * zámerne a v tej kapse visí žľab. */
            /* Pás sa lemovania nedotýka a spodok má o pár milimetrov vyššie.
               Kým ležal líce na líci s poldruhamilimetrovým plechom a spodkom
               v rovine jeho spodnej hrany, prebíjal sa pozinok cez lemovanie
               ako rad svetlých bodiek a nad stĺpmi z neho svietili prúžky. */
            /* Päť milimetrov, nie dva. Vrch pásu je vodorovná plocha videná
               takmer z hrany a na obrazovke s nižšou hustotou (slabý telefón
               kreslí v 1,5) sa jej hĺbka mýli o pár milimetrov — pri dvoch sa
               cez čelo lemovania ešte prebíjal rad bodiek. Škára päť
               milimetrov zvnútra pod lemovaním nie je rozoznateľná. */
            const UZ_ODSTUP = 5, UZ_SPODOK = 0;
            const uzaver = (osX, u0, u1, a, b) => {
              if (u1 - u0 <= 0.01) return;
              const z0 = ramBot + UZ_SPODOK, dz = RAM_H - UZ_SPODOK;
              if (osX) boxFaces(u0, a, z0, u1 - u0, b - a, dz, zinok, [], SHAFT, 0, false, true);
              else boxFaces(a, u0, z0, b - a, u1 - u0, dz, zinok, [], SHAFT, 0, false, true);
            };
            uzaver(false, LEM_T + UZ_ODSTUP, RAM_VSUN, RAM_ZAD, rx1);              // bok pri y = 0
            uzaver(false, W - RAM_VSUN, W - LEM_T - UZ_ODSTUP, RAM_ZAD, rx1);      // bok pri y = W
            uzaver(true, LEM_T + UZ_ODSTUP, RAM_ZAD, LEM_T + UZ_ODSTUP, W - LEM_T - UZ_ODSTUP); // zadné čelo

            /* Väznice nekončia na líci bočného rámu — v modeli idú od 30 mm
               po 3 970 mm pri šírke 4 000, teda ležia na ňom a siahajú takmer
               k lemovaniu. */
            /* Väznice sú odsadené od bočnej hrany, nie na pevnej súradnici —
               inak by pri užšom prístrešku trčali von. */
            const VAZ_VSUN = REF.vazVsun != null ? REF.vazVsun : 30;
            const inY0 = VAZ_VSUN, inY1 = W - VAZ_VSUN;
            /* Koverta pre 3 autá: pozdĺž hĺbky v strede šírky beží nosník
               z dvojice C profilov ako obvodový rám, nesú ho stĺpy stredného
               radu a väznice sa doň zapájajú z oboch strán (Klokočov). */
            const stredRad = Boolean(kvBand() && kvBand().stredRad);
            const midY0 = Math.round(kvStredRadY(W)) - RAM_PAR, midY1 = Math.round(kvStredRadY(W)) + RAM_PAR;
            const vazUseky = stredRad ? [[inY0, midY0], [midY1, inY1]] : [[inY0, inY1]];

            /* --- spojovací kov. V exporte je 24 kusov spojok: v rohoch, kde
               sa stretá bočný a čelný C profil, a na koncoch väzníc. Sú vo
               farbe C profilov, lebo sú z toho istého pozinku. --- */
            const spojHex = zinok;
            const skrutHex = zinok;
            /* Viditeľný spojovací prvok sa kreslí ako šesťhranná hlava na
               líci uholníka. Aktívne Expivi komponenty potvrdzujú telo a
               počet uholníkov, nie priemer/triedu skrutiek ani veľkosť kľúča. */
            /* Spojky, skrutky aj žľab sú celé v hĺbke obvodového rámu, teda
               za lemovaním. Pri pohľade zhora ich vidieť nemôže a maliarske
               triedenie im na spojoch veľkých plôch dovoľovalo vykuknúť —
               preto sa vtedy nekreslia vôbec. */
            const podStrechu = true;
            const skrutka = (cx0, cy0, cz0, os, R, sgn) => {
              if (!podStrechu) return;
              skrutkuj(cx0, cy0, cz0, os, skrutHex, R || 11, os === 'z' ? -1 : (sgn || 1), 7);
            };
            /* Spojka je uholník: plochý plech asi 10 mm hrubý, ohnutý o 90°
               presne v strede, širší ako vyšší. Jedno rameno dosadá na stojinu
               väznice, druhé na stojinu obvodového rámu, a v každom sú dve
               skrutky — štyri na uholník. Na každom konci väznice sú dva, po
               jednom na každej strane dvojice C profilov. */
            /* Odmerané v kompletnej scéne 14069: spojka má obrys 120 × 85 ×
               140 mm — rameno cez šírku je dlhšie než to pozdĺž hĺbky. */
            const UHOL_T = REF.uholT || 8;       // hrúbka plechu
            const UHOL_LY = REF.spojW || 120;    // rameno cez šírku
            const UHOL_LX = REF.spojD || 85;     // rameno pozdĺž hĺbky
            const UHOL_L = UHOL_LX;              // pre odsadenie rohových spojok
            const UHOL_H = REF.spojH || 140;     // výška uholníka
            /* Uholník sedí presne v strede výšky profilu, na ktorý je
               priskrutkovaný — väznica má svoj stred inde než obvodový rám. */
            const zVaz = ramTop - VAZ_H / 2;     // stred priečnej väznice
            const zRam = (ramBot + ramTop) / 2;  // stred obvodového rámu
            const roundedPlate = (axis, a0, u0, z0, thickness, width, height, hex) => {
              const r=4, points=[];
              [[r,r,Math.PI],[width-r,r,1.5*Math.PI],[width-r,height-r,0],[r,height-r,.5*Math.PI]].forEach(c=>{
                for(let k=0;k<=3;k++){const t=c[2]+k*Math.PI/6;points.push([c[0]+r*Math.cos(t),c[1]+r*Math.sin(t)]);}
              });
              const P=(p,d)=>axis==='x'?[a0+d,u0+p[0],z0+p[1]]:[u0+p[0],a0+d,z0+p[1]];
              [0,thickness].forEach(d=>{const pts=points.map(p=>P(p,d));quad(pts,hex,{cull:false,edge:false,normal:axis==='x'?[d?1:-1,0,0]:[0,d?1:-1,0]});});
              for(let i=0;i<points.length;i++){const A=points[i],B=points[(i+1)%points.length];const pts=[P(A,0),P(B,0),P(B,thickness),P(A,thickness)];quad(pts,hex,{normal:faceNormal(pts),cull:false,edge:false});}
            };
            const uholnik = (px, sx, py, sy, zc) => {
              if (!podStrechu) return;
              const z0 = zc - UHOL_H / 2;
              /* Uholník má rovnakú farbu ako profil, na ktorom leží, takže ho
                 od neho odlíši len priznaná hrana — kreslí sa preto s obťahom,
                 nie ako splynutý kus. */
              const ax0 = Math.min(px, px + sx * UHOL_T);
              const ay0 = Math.min(py, py + sy * UHOL_LY);
              roundedPlate('x', ax0, ay0, z0, UHOL_T, UHOL_LY, UHOL_H, spojHex);
              const bx0 = Math.min(px, px + sx * UHOL_LX);
              const by0 = Math.min(py, py + sy * UHOL_T);
              roundedPlate('y', by0, bx0, z0, UHOL_T, UHOL_LX, UHOL_H, spojHex);
              /* Dve skrutky na každom ramene, spolu štyri na uholník.
                 Historická Koverta technická skladba používala túto dvojicu
                 nad sebou; neskoršia vizuálna mriežka omylom zdvojnásobila
                 počet na každom ramene. */
              const roz = UHOL_H * 0.26;
              const xLic = px + sx * UHOL_T;
              const stredR = py + sy * UHOL_LY * 0.55;
              [-1, 1].forEach((k) => skrutka(xLic, stredR, zc + k * roz, 'x', 8, sx));
              const yLic = py + sy * UHOL_T;
              const stredO = px + sx * UHOL_LX * 0.55;
              [-1, 1].forEach((k) => skrutka(stredO, yLic, zc + k * roz, 'y', 8, sy));
            };

            /* --- väznice. Dva C profily chrbtami k sebe: stojiny sa dotýkajú
               v strede dvojice a pásnice idú od nich von. Osi sú odmerané, nie
               dopočítané — v modeli nie sú rozdelené rovnomerne. */
            /* Osi väzníc dáva osnova: delia rozpätie medzi osami čelných
               rámov na rovnaké polia. Na kompletnej scéne 14192 to sedí na
               milimeter (1 021 / 1 846 / 2 672 / 3 497 / 4 323 od odkvapu) a
               pri troch väzniciach dá to isté pravidlo odmerané 1 490 / 2 928
               / 4 366. Žiadna tabuľka rozmerov teda netreba a rozmer na mieru
               vyjde tým istým vzorcom. */
            const osi = kvOsnova().vaz.map((v) => Math.round(v));
            const vaznePary = [];
            osi.forEach((os) => {
              vaznePary.push(os);
              /* Väznica je tá istá dvojica C chrbtami k sebe ako obvodový rám,
                 len nižšia — kreslí sa z rovnakého rezu. Škáru medzi profilmi
                 má zdola vidieť, obvodový rám nie. */
              /* Pri strednom nosníku je väznica z dvoch kusov; inak jeden kus
                 cez celú šírku (tento riadok drží aj QA skript v coordination/). */
              if (stredRad) vazUseky.forEach((u) => cProfil('x', os - VAZ_W, VAZ_W * 2, ramTop - VAZ_H, VAZ_H, u[0], u[1], C_WEB, 5, true, true));
              else
                cProfil('x', os - VAZ_W, VAZ_W * 2, ramTop - VAZ_H, VAZ_H, inY0, inY1, C_WEB, 5, true, true);
              /* Skrutky po dĺžke väznice. Predtým tu neboli vôbec; majiteľ ich
                 na priečnych profiloch chce, tak ako sú na obvodovom ráme —
                 na oboch stojinách dvojica nad sebou, približne po metri.
                 Rozstup je vizuálny pokyn majiteľa, nie statický návrh. */
              const krokV = 1000;
              const poliV = Math.max(1, Math.round((inY1 - inY0) / krokV));
              for (let k = 1; k < poliV; k++) {
                const yv = inY0 + ((inY1 - inY0) * k) / poliV;
                if (stredRad && yv > midY0 - 90 && yv < midY1 + 90) continue;
                [[os - VAZ_W, -1], [os + VAZ_W, 1]].forEach((lico) => {
                  [-1, 1].forEach((d) => skrutka(lico[0], yv, zVaz + d * VAZ_H * 0.22, 'x', 7, lico[1]));
                });
              }
            });
            /* Koniec každej väznice: dva uholníky, po jednom na každej strane
               dvojice C profilov — teda štyri na väznicu. */
            vaznePary.forEach((os) => {
              const konce = [[RAM_VSUN + 6, 1], [W - RAM_VSUN - 6, -1]];
              /* Pri strednom nosníku sedí uholník rovnako hlboko v jeho líci
                 ako pri obvodovom ráme, len zrkadlovo. */
              if (stredRad) konce.push([midY0 + RAM_PAR - 6, -1], [midY1 - RAM_PAR + 6, 1]);
              konce.forEach((bo) => {
                uholnik(os - 5, -1, bo[0], bo[1], zVaz);
                uholnik(os + 5, 1, bo[0], bo[1], zVaz);
              });
            });
            if (stredRad) {
              cProfil('y', midY0, RAM_PAR * 2, ramBot, RAM_H, RAM_ZAD + RAM_PAR + 2, rx1 - RAM_PAR - 2, C_WEB, 0, false, true);
            }

            /* Rohy: uholník spája stojinu čelného a bočného rámu. Jeden na
               roh, teda štyri na prístrešok — v kompletnej scéne 14069 je
               spojok presne 24: dvadsať na koncoch piatich väzníc a štyri v
               rohoch. Dvojica na roh tam robila rad spojok pozdĺž bočného
               rámu, ktorý na modeli nie je. */
            [[RAM_ZAD + 6, 1], [rx1 - 6, -1]].forEach((ce) => {
              [[RAM_VSUN + 6, 1], [W - RAM_VSUN - 6, -1]].forEach((bo) => {
                uholnik(ce[0], ce[1], bo[0], bo[1], zRam);
              });
            });
            /* Pod rohom je ešte jedna skrutka zospodu, presne v strede rohu. */
            [[rx0 + RAM_W / 2, ry0 + RAM_W / 2], [rx0 + RAM_W / 2, ry1 - RAM_W / 2],
             [rx1 - RAM_W / 2, ry0 + RAM_W / 2], [rx1 - RAM_W / 2, ry1 - RAM_W / 2]]
              .forEach((c) => skrutka(c[0], c[1], ramBot, 'z', 10));

            /* --- trapéz: vlna po šírke. Plech siaha pod lemovanie na oboch
               čelách, takže zhora nikde nezostane diera — ani tam, kde je pod
               ním žľab. Voliteľná izolácia mení iba priamo viazané spodné
               líce; jej technická hrúbka sa bez výrobného podkladu nemodeluje. */
            const tx0 = TRAP_ZAD, tx1 = L - TRAP_ODK;
            /* Izolácia je voliteľná výbava. V 3D ju nepredstierame ako
               samostatnú hrubú dosku s vymyslenou technickou hrúbkou:
               zobrazuje sa ako priamo nalepená vrstva na spodnom líci
               trapézového plechu, takže nemôže levitovať ani križovať väznice. */
            const maIzolaciu = Boolean(state.extras['kv-izol']);
            kvAccessoryGeometry.insulation = {
              enabled: maIzolaciu,
              hostBottomZ: trapBot,
              renderZ: trapBot
            };
            /* Podhľad trapézu je pozinkovaný plech, teda chladná kovová
               strieborná — nie teplá sivá farba steny. Odtieň smie prísť z
               dát stránky, aby sa dal doladiť bez zásahu do rendereru. */
            const kvPanel = kvPanelVolba() && state.kvStrecha === 'panel';
            const spodHex = kvPanel ? '#d7d5c8' : maIzolaciu ? '#c7c4bb' : shade(model().trapezSoffitHex || '#cfd6dc', -0.12);
            const vrchHex = model().trapezTopHex || frame;
            /* Plech musí dobehnúť až k zvislému ramenu lemovania. Kým medzi
               nimi ostávala medzera, bolo cez bočné lemovanie vidieť rez
               trapézu. */
            const ty0 = LEM_T, ty1 = W - LEM_T;
            /* Tabuľa trapézu má odmeranú kryciu šírku 1 072 mm a tá sa
               neťahá. Kým sa šírka delila na rovnaké diely, vychádzali pri
               úzkych prístreškoch tabule široké aj meter a štvrť — plech,
               ktorý sa nevyrába. Kladie sa ich toľko, koľko treba, a
               posledná sa oreže, presne ako na streche. */
            /* Krycia šírka je 1 023 mm (tabuľa 1 057 s presahom 34) a tabule
               sa kladú od druhého boku — posledná, tá pri nulovom boku, sa
               oreže. Tak to je v scéne 14069: sedem tabúľ, šesť rozostupov po
               1 023 mm a prvá zľava užšia. */
            /* Vrch plechu ide cez celú plochu, aj pod ramená lemovania. Kým
               sa kreslil len po odkryté pole, ostala pod ramenom diera do
               tela plechu a pri plochom pohľade bolo cez ňu vidieť pod
               strechu — to bol ten svetlý pruh pozdĺž hrany. Prerážať teraz
               nemôže: rameno lemovania siaha od 256 do 260 mm nad spodkom
               rámu a vrch plechu je na 259, takže rameno je vždy nad ním.
               Telo plechu je jeden kváder cez celú strechu — kým bolo po
               tabuliach, mali susedné tabule spoločné bočné líce a na streche
               z toho boli biele čiarky. */
            // Keep the complete sheet body and soffit, but omit the upper
            // surface hidden inside the fascia. Intersecting upper polygons
            // otherwise defeat the painter fallback and cover the fascia.
            const vx0 = Math.max(tx0, LEM_CELO + LEM_COVER), vx1 = Math.min(tx1, L - LEM_CELO - LEM_COVER);
            const vy0 = Math.max(ty0, LEM_BOK + LEM_COVER), vy1 = Math.min(ty1, W - LEM_BOK - LEM_COVER);
            // All four sheet end faces lie inside the opaque fascia. They
            // have no exposed edge in this assembly; emitting them creates
            // intersecting hidden polygons which the painter can misorder.
            /* Veľké plochy plechu sa nesmú obťahovať. Obťah ide 0,35 px za
               obrys plochy a pri plochom pohľade, keď je rameno lemovania
               zúžené na pár pixelov, ho ten pretiahnutý okraj prekryje — presne
               to bolo to „plech pretŕča cez lemovanie". Bez obťahu sa nemá čo
               pretiahnuť; škáry medzi tabuľami sa kreslia zvlášť ako čiary a
               plocha je jedna, takže vnútri ani žiadna škára nevznikne.
               Lícna plocha ide len po odkryté pole — pod ramenami lemovania
               nie je čo vidieť. */
            /* Veľkú plochu plechu rozdelí BSP na kusy podľa rovín rámu a
               väzníc. Kým sa kreslila s vyhladzovaním, na každom takom spoji
               presvital podklad ako svetlý vlások — na streche z toho boli
               tenké čiary krížom cez vlnu. crispEdges ich posadí presne na
               seba. */
            /* Koverta final 100: clean long-rib shell.
               TRAP_H a TRAP_KRYT ostávajú z aktívnych dát. Všetky facet y jednej
               vlny bežia bez segmentácie cez celý viditeľný otvor strechy.
               Spodok má jednu pevnú materiálovú farbu bez normal-dependent
               shadingu; tým sa na podhľade nemôže objaviť antracitový pás. */
            const vlnRoztec = 204.56; // measured directly from the original Expivi sheet mesh
            const RIB_CROWN_VIS = 17.9;
            const RIB_SHOULDER_VIS = 50.45;
            const TRAP_SKIN_VIS = 0.5; // source sheet thickness

            const trapProfile01 = (y) => {
              const raw = ty1 - y;
              const phase = ((raw % vlnRoztec) + vlnRoztec) % vlnRoztec;
              const d = Math.min(phase, vlnRoztec - phase);
              if (d <= RIB_CROWN_VIS) return 1;
              if (d >= RIB_SHOULDER_VIS) return 0;
              return 1 - (d - RIB_CROWN_VIS) / (RIB_SHOULDER_VIS - RIB_CROWN_VIS);
            };
            const trapUpperZ = (y) =>
              trapBot + TRAP_SKIN_VIS + (TRAP_H - TRAP_SKIN_VIS) * trapProfile01(y);
            const trapLowerZ = (y) => trapUpperZ(y) - TRAP_SKIN_VIS;

            const trapBreaks = (y0, y1) => {
              const cuts = [y0, y1];
              const first = Math.floor((ty1 - y1) / vlnRoztec) - 1;
              const last = Math.ceil((ty1 - y0) / vlnRoztec) + 1;
              for (let k = first; k <= last; k++) {
                const axis = ty1 - k * vlnRoztec;
                [-RIB_SHOULDER_VIS, -RIB_CROWN_VIS, RIB_CROWN_VIS, RIB_SHOULDER_VIS].forEach((off) => {
                  const y = axis + off;
                  if (y > y0 + 1e-6 && y < y1 - 1e-6) cuts.push(y);
                });
              }
              cuts.sort((a, b) => a - b);
              return cuts.filter((v, i) => !i || Math.abs(v - cuts[i - 1]) > 1e-6);
            };

            const drawTrapSurface = (x0, x1, y0, y1, zAt, hex, upward) => {
              if (x1 <= x0 || y1 <= y0) return;
              const cuts = trapBreaks(y0, y1);
              for (let i = 0; i < cuts.length - 1; i++) {
                const a = cuts[i], b = cuts[i + 1];
                const za = zAt(a), zb = zAt(b);
                const pts = upward
                  ? [[x0, a, za], [x1, a, za], [x1, b, zb], [x0, b, zb]]
                  : [[x0, a, za], [x0, b, zb], [x1, b, zb], [x1, a, za]];
                let tone = hex;
                if (upward) {
                  const mid = (a + b) / 2;
                  const flat = Math.abs(zb - za) < 0.01;
                  const high = trapProfile01(mid) > 0.5;
                  /* Profil ostáva fyzicky 3D, ale materiál je jeden plech.
                     Predošlé kontrasty -5,5/+3,5 % vytvorili pri zmenšení
                     interferenčné vlny a strecha vyzerala pokrčená. Jemný
                     rozdiel zachová čitateľný smer rebier bez moiré. */
                  /* Vlna musí byť čitateľná ako plech: bok rebra odvrátený od
                     svetla je tmavší, dno vlny o odtieň tmavšie než hrebeň. */
                  tone = flat ? shade(hex, high ? 0.03 : -0.08)
                              : shade(hex, zb > za ? -0.32 : -0.17);
                }
                const cavity = upward ? 0 : trapProfile01((a + b) / 2);
                // Less skylight reaches the recessed upper channel. The paint
                // stays identical; only incident light changes with depth.
                const surfaceNormal = faceNormal(pts);
                if (!upward) tone = shade(hex, -0.16 * cavity);
                quad(pts, tone, {
                  /* Podhľad trapézu je ten istý pozinkovaný plech ako C
                     profily pod ním. Kým sa tieňoval ako náter, bol z neho
                     zdola plochý sivý obdĺžnik, hoci vlna má tvar. */
                  material: upward ? undefined : 'zincmat',
                  normal: surfaceNormal,
                  cull: true,
                  edge: false,
                  raw: false,
                  seamless: true,
                  sealSplits: true
                });
              }
            };

            /* One exact cut plane closes each concealed sheet edge. It belongs
               to the flashing pocket, not to the visible single-colour soffit,
               and therefore keeps one roof/flashing finish through its height.
               Splitting it into light and dark halves exposed the light half
               through every valley when viewed from above. */
            // The L flashing stays open beneath its horizontal arm. Artificial
            // vertical closure curtains hid the corrugated sheet's actual ends.


            /* Všetko mimo tohto otvoru je trvalo pod nepriehľadným lemovaním.
               Negenerovať tieto skryté plochy je fyzická oklúzia, nie camera
               hack, a odstráni to zdroj svetlých/tmavých škrabancov na atike. */
            /* Sendvičový panel: jadro 3 cm pod vlnou 4 cm, spodok rovný ako
               pri paneli Soltec — zdola teda plochý podhľad, nie vlna. */
            if (kvPanel) {
              /* Sendvičový panel zdola presne ako pri Soltec SL: hladký
                 podhľad v RAL 9002 (#d7d5c8), jedna plocha bez vĺn a bez
                 priečnych škár — tak ho kreslí aj rad SL. */
              const zp = trapBot - 30;
              quad([[tx0, ty0, zp], [tx0, ty1, zp], [tx1, ty1, zp], [tx1, ty0, zp]], spodHex,
                   { normal: [0, 0, -1], cull: true, edge: false });
            } else {
              drawTrapSurface(tx0, tx1, ty0, ty1, trapLowerZ, spodHex, false);
            }
            /* Keep the real soffit under the flashing. The upper skin needs
               only a narrow hidden lap beneath the inner edge: cropping it
               exactly at the aperture exposed a jagged lower-skin cut, while
               the full hidden sheet won isolated depth samples on the arm. */
            const trapLap = 6;
            const lx0 = Math.max(tx0, vx0 - trapLap), lx1 = Math.min(tx1, vx1 + trapLap);
            const ly0 = Math.max(ty0, vy0 - trapLap), ly1 = Math.min(ty1, vy1 + trapLap);
            drawTrapSurface(lx0, lx1, ly0, ly1, trapUpperZ, vrchHex, true);
            /* Pod ramenom lemovania plech pokračuje až k zvislému ramenu.
               Kým končil 6 mm za hranou, bolo pri šikmom pohľade zhora do
               kapsy pod ramenom vidieť zubatý rez vlny na bokoch strechy.
               Skrytá časť má hrebeň o TRAP_HIDDEN_CLEAR nižšie, takže sa
               v hĺbke nebije s ramenom a na lemovaní sa neobjavia bodky. */
            const TRAP_HIDDEN_CLEAR = 12;
            const trapHiddenZ = (y) =>
              trapBot + TRAP_SKIN_VIS + (TRAP_H - TRAP_SKIN_VIS - TRAP_HIDDEN_CLEAR) * trapProfile01(y);
            /* Len na koncoch vĺn: pozdĺž bokov ide rez rovnobežne s rebrom
               a nie je čo vidieť, dlhé skryté pásy tam len mýlia triedenie. */
            drawTrapSurface(tx0, lx0, ly0, ly1, trapHiddenZ, vrchHex, true);
            drawTrapSurface(lx1, tx1, ly0, ly1, trapHiddenZ, vrchHex, true);
            /* Pozdĺž bokov končil vrch plechu 6 mm za hranou lemovania a
               cez medzeru k zvislému ramenu bolo zhora vidieť priečne
               profily pod strechou. Zhora smie byť vidieť len plech a
               lemovanie: medzeru zatvorí rovný pás na úrovni dna vlny,
               hlboko pod ramenom, takže sa s ním v hĺbke nebije. */
            const trapDnoZ = () => trapBot + TRAP_SKIN_VIS;
            /* Pás sa nesmie dotknúť vnútornej strany čela. Čelo lemovania je
               plech hrúbky 1,5 mm a kým pás končil presne na jeho rube,
               delilo ho od lícnej plochy len tých 1,5 mm — hĺbkový test ich
               miestami nerozsúdil a na čele boli v rade svetlé bodky. Pás je
               vodorovný a z kamery ho vidno takmer z hrany; pri takej ploche
               sa hĺbka na obrazovke s hustotou 1 mýli aj o pár milimetrov,
               preto šesť. Pod ním je v tom mieste horná pásnica obvodového
               profilu a nad ním rameno lemovania, takže sa nič neodkryje. */
            const TRAP_DNO_VOLA = 6;
            drawTrapSurface(tx0, tx1, ty0 + TRAP_DNO_VOLA, ly0, trapDnoZ, vrchHex, true);
            drawTrapSurface(tx0, tx1, ly1, ty1 - TRAP_DNO_VOLA, trapDnoZ, vrchHex, true);

            /* The continuous inner flashing turns above own these four cut
               planes. Separate sheet end caps would be coplanar duplicates
               here and would reintroduce the dotted z-fighting seam. */

            /* Žiadne plošné „kontaktné tiene“ ani 2 mm spojové pruhy na
               podhľade. Reálny profil, C-profily a svetlo vytvárajú vlastné
               tienenie; tie overlay pásy boli zdrojom falošných línií a
               blikajúcich švov. */

            /* --- lineárne LED osvetlenie -------------------------------
               Svetlo visí na priečnych profiloch, nie po obvode: majiteľ to
               opravil s tým, že na realizáciách bývajú pásy práve na
               väzniciach. Sedí to aj s konštrukciou — väznica je jediný
               nosník, ktorý ide cez celý priestor a má rovný spodok široký
               116 mm, takže hliníkový profil má na čom držať a svetlo padá
               do stredu prístrešku, nie po jeho okraji.

               Profil má rozmery bežného vonkajšieho LED profilu
               (asi 30 mm široký a 12 mm vysoký). Predtým bol 8-14 × 4-8 mm a
               na modeli z neho ostal vlások — majiteľ to vytkol ako „moc
               tenké". Rozmery ostávajú vizuálnou proporciou, nie výrobnou
               kótou konkrétneho profilu. */
            if (Boolean(state.extras['kv-led'])) {
              kvAccessoryGeometry.led.enabled = true;
              kvAccessoryGeometry.led.blockedPosts = [];
              const ledW = Math.max(24, Math.min(32, VAZ_W * 2 * 0.26));
              const ledT = Math.max(10, Math.min(14, VAZ_H * 0.08));
              const diffT = 2;
              const zVazBot = ramTop - VAZ_H;
              const ledZ = zVazBot - ledT;
              /* Rovnaký pásik ako pri Soltecu: hliník a mliečny kryt, bez žiary. */
              const ledProfile = LED_PROFIL;
              const ledLight = LED_KRYT;

              const ledSurface = (x, y, dx, dy) => {
                /* Geometry is calculated at every camera angle so resize/contact
                   QA can inspect the anchor. The actual underside profile stays
                   culled from above because the opaque roof physically hides it. */
                boxFaces(x, y, ledZ, dx, dy, ledT, ledProfile, [], SHAFT);
                const ix = dx > dy ? ledW * 0.18 : 0;
                const iy = dy > dx ? ledW * 0.18 : 0;
                const lx = x + ix, ly = y + iy;
                const ldx = Math.max(1, dx - ix * 2), ldy = Math.max(1, dy - iy * 2);
                boxFaces(lx, ly, ledZ - diffT, ldx, ldy, diffT, ledLight, ['-z'], SHAFT);
                quad([[lx, ly, ledZ - diffT], [lx + ldx, ly, ledZ - diffT],
                      [lx + ldx, ly + ldy, ledZ - diffT], [lx, ly + ldy, ledZ - diffT]],
                     ledLight, { normal: [0, 0, -1], cull: true, edge: false, fit: false });
              };

              const ledRun = (side, x, y, dx, dy) => {
                if (Math.max(dx, dy) <= ledW) return;
                kvAccessoryGeometry.led.runs.push({
                  side, x, y, dx, dy,
                  profileBottomZ: ledZ,
                  profileTopZ: ledZ + ledT,
                  hostBottomZ: zVazBot
                });
                ledSurface(x, y, dx, dy);
              };

              /* Subtract real post footprints from a host interval. The strip
                 follows the purlin across the whole shelter, but never passes
                 through a steel post head just to keep a drawn line visually
                 continuous. */
              const subtractIntervals = (from, to, blockers) => {
                const clipped = blockers
                  .map((b) => [Math.max(from, b[0]), Math.min(to, b[1])])
                  .filter((b) => b[1] > b[0])
                  .sort((a, b) => a[0] - b[0]);
                const out = [];
                let cur = from;
                clipped.forEach((b) => {
                  if (b[0] - cur > ledW * 1.5) out.push([cur, b[0]]);
                  cur = Math.max(cur, b[1]);
                });
                if (to - cur > ledW * 1.5) out.push([cur, to]);
                return out;
              };

              const ledXs = postXs();
              const ledN = ledXs.length;
              const ledVsun = kvMeasured() ? kvMeasured().postInset : Number(model().postInset) || 0;
              const ledSections = ledXs.map((_, i) => kvStlpRez(i, ledN));
              /* Stredný stĺp môže stáť len na jednej strane (tam, kde je
                 stena); kde nestojí, svetlo sa neprerušuje. */
              const ledMiesta = kvMiestaStlpov().filter((mi) => !mi.celo);
              ledXs.forEach((px, i) => {
                const stoji = (strana) => ledMiesta.some((mi) => mi.xi === i && mi.strana === strana);
                kvAccessoryGeometry.led.blockedPosts.push({
                  axis: 'x', index: i, from: px, to: px + ledSections[i].d,
                  rearY0: ledVsun, rearY1: stoji(0) ? ledVsun + ledSections[i].w : ledVsun,
                  frontY0: stoji(1) ? W - ledVsun - ledSections[i].w : W - ledVsun, frontY1: W - ledVsun
                });
              });

              /* Pás beží stredom väznice od jedného obvodového rámu k druhému.
                 Kde pod väznicou stojí stĺp, sa preruší — hlava stĺpa dosadá
                 priamo pod profil a svetlo cez oceľ neprejde. */
              const ledY0 = RAM_VSUN + RAM_PAR, ledY1 = W - RAM_VSUN - RAM_PAR;
              osi.forEach((os, i) => {
                const x = os - ledW / 2;
                const yBlocks = [];
                kvAccessoryGeometry.led.blockedPosts.forEach((b) => {
                  if (b.to <= x || b.from >= x + ledW) return;
                  if (b.rearY1 > b.rearY0) yBlocks.push([b.rearY0, b.rearY1]);
                  if (b.frontY1 > b.frontY0) yBlocks.push([b.frontY0, b.frontY1]);
                });
                if (stredRad) yBlocks.push([midY0, midY1]);
                subtractIntervals(ledY0, ledY1, yBlocks).forEach((seg) => {
                  ledRun('vaznica' + i, x, seg[0], ledW, seg[1] - seg[0]);
                });
              });
            }

            /* --- odkvap. Na odkvapovej hrane ostáva za rámom 159 mm previsu
               a žľab visí presne v tej kapse, hore pod lemovaním. Preto ho
               zboku nevidno — bočné lemovanie ide cez celú hĺbku a zakryje
               jeho čelá — a spod strechy z neho vidno len kus. --- */
            if (maOdkvap()) {
              const refs = window.KV_DRAIN_REFERENCE;
              if (!refs) throw new Error('Missing original Koverta drainage geometry');
              const rows = postXs(), row = rows.length - 1;
              const section = kvStlpRez(row, rows.length);
              const postX = rows[row], postFace = postX + section.d;
              const inset = kvMeasured() ? kvMeasured().postInset : Number(model().postInset) || 0;
              /* Priemer zvodu. Majiteľ pôvodne žiadal 93 % šírky stĺpa; po
                 zhliadnutí záberov to zrušil — rúra takej hrúbky je na pohľad
                 rovnako široká ako stĺp. Platí priemer obnovenej pôvodnej
                 siete Expivi, teda 80 mm.
                 Priemer bol chvíľu naviazaný na stĺp (0,6 × jeho šírka), aby
                 na užšom 100 mm stĺpe nevyzeral rovnako široko. Tým ale zvod
                 menil hrúbku podľa rozmeru prístreška: rovnaká rodina mala pri
                 6200 mm rúru 60 mm a pri 7000 mm 80 mm, a záhradné prístrešky
                 so 150 mm stĺpom nesedeli s autoprístreškami. Zvod je jeden
                 výrobok a má jeden priemer — majiteľ to tak aj žiada. Ostáva
                 teda pevných 80 mm; aj na 100 mm stĺpe je to stále užšie ako
                 stĺp a ďaleko od 93 %, ktoré vytkol. */
              const PIPE_MM = 80;
              const radius = PIPE_MM / 2, standoff = 17;
              const pipeX = postFace + radius + standoff, pipeY = inset + section.w / 2;
              const gutterShift = L - 6000;
              /* Ktorú z dvoch odmeraných sietí použiť. Rozhoduje to jediné, čo
                 rozlišuje ich tvar: ako ďaleko je rúra od výpuste žľabu.
                 „six“ má rúru priamo pod výpusťou a ide rovno dole, „four“ ju
                 má 943 mm vo vnútri a šikmým úsekom sa k nej vracia.
                 Voľba visela na počte stĺpov (postLayout().n === 2), čo je iná
                 otázka. Záhradné prístrešky majú stĺpy vždy na kraji, teda dva
                 v rade a rúru 20 mm od výpuste — dostávali však „four“ a jeho
                 943 mm šikmina sa stlačila na dvadsať milimetrov. To je tá
                 deformácia. Berie sa sieť, ktorej vlastné odsadenie je bližšie
                 k skutočnému; rozdiel potom pohltí prázdny pás medzi rúrou
                 a žľabom, na čo je dosť krátky. */
              const outletX = L - 84;
              const odsadenie = pipeX - outletX;
              const four = Math.abs(odsadenie + 943) < Math.abs(odsadenie);
              const ref = refs[four ? 'four' : 'six'];
              const sourcePipeX = four ? 4973 : 5916;
              const pipeShift = pipeX - sourcePipeX;
              /* Zvod sa posúva k aktívnemu stĺpu, žľab k aktívnej odkvapovej
                 hrane, a tie dva posuny sa nerovnajú. Rozdiel musí pohltiť
                 prechod medzi nimi — nikdy nie samotná rúra ani žľab, inak sa
                 koleno na päte roztiahne alebo stlačí a zakončenie prestane
                 vyzerať ako na autoprístreškoch. Rampa preto leží celá
                 v prázdnom páse medzi koncom kolmej rúry a žľabom: v sieti
                 „four“ medzi x 5150 a 5800 (rúra končí na 5077, výtok začína
                 na 5800), v sieti „six“ medzi z 1500 a 2400 (rúra končí na
                 1360, žľab začína na 2500). Rúra aj žľab tak ostávajú tuhé
                 a majú na oboch rodinách presne rovnaký prierez aj koleno. */
              const GAP = four ? { at: (p) => p[0], from: 5150, to: 5800 }
                : { at: (p) => p[2], from: 1500, to: 2400 };
              const mapPoint = (p) => {
                const transition = Math.max(0, Math.min(1, (GAP.at(p) - GAP.from) / (GAP.to - GAP.from)));
                const dx = pipeShift + (gutterShift-pipeShift)*transition;
                const near = pipeY - 55;
                const wy = p[1] <= 150 ? p[1]+near : p[1] >= 6850 ? p[1]+W-7000
                  : p[1]+near+(W-7000-near)*(p[1]-150)/6700;
                const z = p[2] < 200 ? p[2] : p[2] > 2300 ? p[2]+H-2398
                  : p[2]+(H-2398)*(p[2]-200)/2100;
                /* Priemer sa už nemení, takže rúra ide do scény presne
                   v prierezoch pôvodnej siete. Predtým sa rozdiel rozpúšťal
                   posunom po normále, čo pätu rúry namiesto zúženia rozšírilo
                   — normály sú tam otočené dnu a 60 mm rúra mala pri dlažbe
                   98 mm koleno. Tá oprava už netreba. */
                return [p[0]+dx, wy, z];
              };
              const vertices = ref.vertices.map(mapPoint);
              /* Z pôvodnej siete ostáva len päta s kolenom (pod 260 mm) a žľab
                 (od 2 540 mm). Rúra medzi nimi sa kreslí nanovo: sieť sa kvôli
                 rôznej výške a odsadeniu naťahovala po úsekoch, prierez rúry
                 sa v šikmine skosil a kolená boli ostré — zvod vyzeral
                 rozlámaný. Teraz je to jedna okrúhla rúra 80 mm po dráhe
                 s oblúkmi ako na skutočnom zvode (dve 45° kolená). */
              const PATA_Z = 260, ZLAB_Z = 2540;
              let ponechane = 0;
              ref.triangles.forEach(tri => {
                const zs = tri.map(i => ref.vertices[i][2]);
                if (!(Math.max(...zs) < PATA_Z || Math.min(...zs) >= ZLAB_Z)) return;
                ponechane++;
                const pts=tri.map(i=>vertices[i]);
                quad(pts,frame,{normal:faceNormal(pts),vertexNormals:tri.map(i=>ref.normals[i]),cull:false,edge:false});
              });
              const pataHore = Math.max(...vertices.filter((q, i) => ref.vertices[i][2] < PATA_Z).map(q => q[2])) - 2;
              const zZlab = 2543.5 + H - 2398 + 6;
              const dx = outletX - pipeX;
              /* Kolená sú tvarovky: krátky oblúk s polomerom tesne nad
                 polomerom rúry. Dlhý 110 mm oblúk robil zo šikminy krivú
                 „S“ rúru (hlásenie majiteľa z 19. 12. 2026). */
              const ohyb = Math.round(radius * 1.6);
              const bodyDraha = [[pipeX, pataHore]];
              /* Dráha presne podľa pôvodnej siete „four“: rúra ide po stĺpe
                 hore takmer pod rám, potom mierne stúpajúcou šikminou tesne
                 pod nosníkom k výpusti a krátkym zvislým kusom do žľabu —
                 výšky kolien sú výšky zo siete, prepočítané na výšku H
                 rovnako ako zvyšok siete. Mení sa len to, že je to
                 jedna okrúhla rúra s plynulými kolenami. */
              if (Math.abs(dx) > 24) {
                const zMap = (z) => z + (H - 2398) * Math.min(1, (z - 200) / 2100);
                const hore = zMap(2330);
                const dole = zMap(2010);
                bodyDraha.push([pipeX, dole], [outletX, hore]);
              }
              bodyDraha.push([outletX, zZlab]);
              /* Zaoblenie rohov: každý vnútorný bod dráhy nahradí kvadratický
                 oblúk, ktorý sa dotýka oboch susedných úsekov. */
              const draha = [bodyDraha[0]];
              for (let i = 1; i < bodyDraha.length - 1; i++) {
                const [a, b, c] = [bodyDraha[i - 1], bodyDraha[i], bodyDraha[i + 1]];
                const d1 = Math.hypot(b[0] - a[0], b[1] - a[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
                const r = Math.min(ohyb, d1 * 0.45, d2 * 0.45);
                const p1 = [b[0] + (a[0] - b[0]) * r / d1, b[1] + (a[1] - b[1]) * r / d1];
                const p2 = [b[0] + (c[0] - b[0]) * r / d2, b[1] + (c[1] - b[1]) * r / d2];
                for (let k = 0; k <= 10; k++) {
                  const t = k / 10, u = 1 - t;
                  draha.push([u * u * p1[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * b[1] + t * t * p2[1]]);
                }
              }
              draha.push(bodyDraha[bodyDraha.length - 1]);
              /* Objímky tvaroviek: na oboch koncoch každého kolena krátky
                 prstenec o pár mm širší než rúra — tak koleno vyzerá ako
                 nasunutá tvarovka, nie ako ohnutá hadica. */
              const objimky = [];
              for (let i = 1; i < bodyDraha.length - 1; i++) {
                const [a, b, c] = [bodyDraha[i - 1], bodyDraha[i], bodyDraha[i + 1]];
                const d1 = Math.hypot(b[0] - a[0], b[1] - a[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
                const r = Math.min(ohyb, d1 * 0.45, d2 * 0.45);
                objimky.push([[b[0] + (a[0] - b[0]) * r / d1, b[1] + (a[1] - b[1]) * r / d1], [(a[0] - b[0]) / d1, (a[1] - b[1]) / d1]]);
                objimky.push([[b[0] + (c[0] - b[0]) * r / d2, b[1] + (c[1] - b[1]) * r / d2], [(c[0] - b[0]) / d2, (c[1] - b[1]) / d2]]);
              }
              const SEG = 20, krzy = [];
              draha.forEach((q, i) => {
                const pr = draha[Math.max(0, i - 1)], nx = draha[Math.min(draha.length - 1, i + 1)];
                const tx = nx[0] - pr[0], tz = nx[1] - pr[1], tl = Math.hypot(tx, tz) || 1;
                const n = [tz / tl, 0, -tx / tl];         // kolmica v rovine dráhy
                krzy.push([...Array(SEG)].map((_, k) => {
                  const a = k * Math.PI * 2 / SEG, c = Math.cos(a), sn = Math.sin(a);
                  const nor = [n[0] * c, sn, n[2] * c];
                  return { p: [q[0] + nor[0] * radius, pipeY + nor[1] * radius, q[1] + nor[2] * radius], n: nor };
                }));
              });
              let rurTroj = 0;
              for (let i = 0; i < krzy.length - 1; i++) for (let k = 0; k < SEG; k++) {
                const A = krzy[i][k], B = krzy[i][(k + 1) % SEG], C = krzy[i + 1][(k + 1) % SEG], D = krzy[i + 1][k];
                quad([A.p, B.p, C.p, D.p], frame, { normal: faceNormal([A.p, B.p, C.p, D.p]), vertexNormals: [A.n, B.n, C.n, D.n], cull: false, edge: false });
                rurTroj += 2;
              }
              objimky.forEach(([q, smer]) => {
                const n = [smer[1], 0, -smer[0]];
                const kruh = (posun, rr) => [...Array(SEG)].map((_, k) => {
                  const a = k * Math.PI * 2 / SEG, c = Math.cos(a), sn = Math.sin(a);
                  const nor = [n[0] * c, sn, n[2] * c];
                  return { p: [q[0] + smer[0] * posun + nor[0] * rr, pipeY + nor[1] * rr, q[1] + smer[1] * posun + nor[2] * rr], n: nor };
                });
                const A0 = kruh(-4, radius + 3), A1 = kruh(26, radius + 3);
                const I0 = kruh(-4, radius), I1 = kruh(26, radius);
                for (let k = 0; k < SEG; k++) {
                  const k1 = (k + 1) % SEG;
                  const P = [A0[k].p, A0[k1].p, A1[k1].p, A1[k].p];
                  quad(P, frame, { normal: faceNormal(P), vertexNormals: [A0[k].n, A0[k1].n, A1[k1].n, A1[k].n], cull: false, edge: false });
                  /* Čelá objímky — inak by bolo pod uhlom vidieť škáru. */
                  [[I0, A0, -1], [I1, A1, 1]].forEach(([I, A, zn]) => {
                    const Q = [I[k].p, I[k1].p, A[k1].p, A[k].p];
                    quad(Q, frame, { normal: [smer[0] * zn, 0, smer[1] * zn], cull: false, edge: false });
                  });
                }
              });
              kvAccessoryGeometry.gutter = {enabled:true,source:ref.source,
                x0:L-146.5,x1:L-21.5,y0:9.4+pipeY-55,y1:W-10,
                zBottom:2543.5+H-2398,zTop:2611+H-2398,outletX:L-84,
                pocket:{xMin:L-RAM_ODK,xMax:L,zMin:zBot,zMax:ramTop}};

              /* Žľabové háky. Majiteľ ich na zábere hľadal a neboli tam — žľab
                 visel vo vzduchu. Hák obopína dno žľabu a druhým ramenom sa
                 opiera o stojinu obvodového rámu, celý ostáva v kapse za
                 lemovaním, takže nič nepretŕča cez odkvapovú hranu. Rozstup aj
                 prierez sú vizuálne proporcie, nie výrobný údaj. */
              const gx0 = L - 146.5, gx1 = L - 21.5;
              const gzB = 2543.5 + H - 2398;
              const hookT = 4, hookW = 26;
              const yFrom = 9.4 + pipeY - 55, yTo = W - 10, gSpan = yTo - yFrom;
              const nHooks = Math.max(2, Math.round(gSpan / 700));
              const hookHex = shade(frame, -0.08);
              const hooks = [];
              for (let i = 0; i <= nHooks; i++) {
                const hy = yFrom + (gSpan * i) / nHooks;
                if (Math.abs(hy - pipeY) < 90) continue;          // výpust nechávame voľnú
                const y0h = Math.min(Math.max(hy - hookW / 2, yFrom), yTo - hookW);
                boxFaces(gx0 - 5, y0h, gzB - hookT, (gx1 + 5) - (gx0 - 5), hookW, hookT, hookHex, [], SHAFT);
                boxFaces(gx0 - 5, y0h, gzB - hookT, hookT, hookW, Math.max(8, ramTop - (gzB - hookT)), hookHex, [], SHAFT);
                hooks.push({ y: Math.round(y0h + hookW / 2), z: Math.round(gzB - hookT) });
              }
              kvAccessoryGeometry.gutter.hangers = { count: hooks.length, pitch: Math.round(gSpan / nHooks), at: hooks };

              const clamps=[];
              [H*.28,H*.70].forEach(z=>{
                // Mounting plate touches the post; annular straps follow the
                // source 80 mm tube without turning into crosswise cylinders.
                boxFaces(postFace-2,pipeY-12,z-5,standoff+4,24,10,shade(frame,-.08),[],SHAFT);
                const seg=24;
                for(let k=0;k<seg;k++){
                  const aa=k*Math.PI*2/seg,bb=(k+1)*Math.PI*2/seg;
                  const A=[pipeX+Math.cos(aa)*(radius+1.5),pipeY+Math.sin(aa)*(radius+1.5)], B=[pipeX+Math.cos(bb)*(radius+1.5),pipeY+Math.sin(bb)*(radius+1.5)];
                  quad([[...A,z-7],[...B,z-7],[...B,z+7],[...A,z+7]],shade(frame,-.08),{normal:[Math.cos((aa+bb)/2),Math.sin((aa+bb)/2),0],edge:false,cull:false});
                }
                clamps.push({z,bridgeX0:postFace-2,bridgeX1:postFace+standoff+2,postFaceX:postFace,pipeNearX:pipeX-radius});
              });
              /* Zakončenie rúry pri dlažbe. Meria sa z hotových bodov a hlási
                 sa v súradniciach rúry, aby sa dalo overiť, že autoprístrešky
                 aj záhradné prístrešky končia rovnako — to je jediný spôsob,
                 ako to porovnať naprieč rodinami, kde rúra stojí inde. */
              const pata = vertices.filter((q) => q[2] < 260);
              const terminal = pata.length ? {
                zMax: Math.round(Math.max(...pata.map((q) => q[2]))),
                dxMin: Math.round(Math.min(...pata.map((q) => q[0])) - pipeX),
                dxMax: Math.round(Math.max(...pata.map((q) => q[0])) - pipeX),
                dyMin: Math.round(Math.min(...pata.map((q) => q[1])) - pipeY),
                dyMax: Math.round(Math.max(...pata.map((q) => q[1])) - pipeY)
              } : null;
              kvAccessoryGeometry.downpipe={enabled:true,source:ref.source,radius,pipeCenter:[pipeX,pipeY],standoff,terminal,
                /* Ako ďaleko je rúra od výpuste a ako ďaleko je v zvolenej
                   sieti. Čím väčší rozdiel, tým viac sa sieť naťahuje; keď
                   sa vyberie tá nesprávna, jej šikmina sa zdeformuje. */
                outletOffset:Math.round(odsadenie), sourceOffset: four ? -943 : 0,
                post:{x0:postX,x1:postFace,y0:inset,y1:inset+section.w},clamps,
                vertexCount:vertices.length,triangleCount:ponechane+rurTroj,
                pipePath:draha.map(q=>[Math.round(q[0]),Math.round(q[1])]),
                pathBounds:{xMin:Math.min(...vertices.map(p=>p[0])),xMax:Math.max(...vertices.map(p=>p[0])),
                  yMin:Math.min(...vertices.map(p=>p[1])),yMax:Math.max(...vertices.map(p=>p[1])),
                  zMin:Math.min(...vertices.map(p=>p[2])),zMax:Math.max(...vertices.map(p=>p[2]))}};
            }

          };

          if (panelRoof && model().roofKit === 'koverta') {
            drawKovertaRoof();
          } else if (panelRoof) {
            const x0 = 0, x1 = L, y0 = 0, y1 = W;
            const fw = post;                           // frame 170/120 on a 120 post: flush
            const inX0 = x0 + fw, inX1 = x1 - fw, inY0 = y0 + fw, inY1 = y1 - fw;

            /* F carries a real cross-width roof plane inside a level frame. SL
               keeps its separate, visible long-axis slope. The current technical
               sheets specify F170 as 170/120 + R150 150/50 and F240 as 240/150 +
               R160 160/80; depth is always the first secondary-profile number. */
            const sec = model().secBeam || [80, 50];
            const PANEL = 30;                  // every carport and canopy model says "ISO panel 30 mm"
            /* SL kryje strešný sendvičový panel: jadro 3 cm a navrchu vlna
               4 cm, spolu 7 cm (podľa majiteľa a fotiek realizácie SL170).
               Panel leží na priečnych profiloch a vlny bežia kolmo na ne,
               teda pozdĺž dĺžky. Vrch vĺn končí tesne pod hornou hranou rámu. */
            const slSendvic = /^SL/i.test(String(state.model)) && model().roofSheet !== 'trapez' && model().glazed !== true;
            const RIB = slSendvic ? 40 : 0;
            const rw = sec[1];
            const rd = integratedFall
              ? sec[0]
              : Math.min(sec[0], Math.max(24, beam - Math.round(beam * 0.15) - PANEL));
            const rimHigh = bz + beam + (fallShown ? fall : 0);
            const rimLow = bz + beam;
            const zRim = (x) => rimHigh + ((rimLow - rimHigh) * (x - x0)) / (x1 - x0);
            /* both gaps are read off the frame depth, so a 240 section simply
               gets a deeper reveal at the top and more air underneath */
            /* Air under the beams and the reveal under the rim are drawing
               choices, not catalogue dimensions - so where the fall has to be
               hidden they give way to it first, and the profiles sit up close
               under the rim. Where it is shown they keep the air, because an
               SL has nothing to hide. */
            const clear = Math.round(beam * (fallShown ? 0.20 : 0.05));
            const reveal = Math.max(8, Math.round(beam * (fallShown ? 0.15 : 0.06)));
            /* Non-F panel systems retain their previous packing calculation. */
            const room = Math.max(0, beam - clear - rd - PANEL - reveal);
            const hide = fallShown ? 0 : Math.min(fall, room);
            const drop = (x) => hide * ((x - inX0) / Math.max(1, inX1 - inX0));
            const secTop = (x) => (slSendvic
              ? (fallShown ? zRim(x) : rimLow) - 4 - RIB - PANEL
              : (fallShown ? zRim(x) : rimLow) - beam + clear + rd);
            const integratedSpan = Math.max(1, inY1 - inY0);
            const integratedDrop = integratedSpan * (fallPct / 100);
            /* Canonical panel top-plane function. For F, y0 is the high side and
               y1 is the P1/P5/P3 water-exit side. The complete official 2 % fall
               is kept inside the horizontal perimeter envelope. */
            const roofZ = (x, y) => integratedFall
              ? bz + beam - reveal - integratedDrop * ((y - inY0) / integratedSpan)
              : secTop(x) + (fallShown ? 0 : hide - drop(x)) + PANEL;
            const panelTopZ = (x, y) => roofZ(x, y);
            const panelBottomZ = (x, y) => roofZ(x, y) - PANEL;
            const integratedSecTop = bz + Math.round((beam - rd) / 2) + rd;

            if (integratedFall) {
              /* All four F rails share the same top and bottom datum. */
              mitreRing(x0, y0, x1, y1, bz, fw, beam, frame, null, model().rimSoffitHex);
            } else {
              /* Priznaný spád: horná rovina rámu klesá pozdĺž dĺžky, ale rohy
                 sú rezané na pokos rovnako ako na vodorovnom ráme. */
              mitreRing(x0, y0, x1, y1, zRim(x1) - beam, fw, beam, frame, zRim, model().rimSoffitHex);
            }
            layer = roofBase;

            /* Secondary members are true catalogue rectangles. Integrated F
               members stay horizontal while the panel plane changes height
               across their span; SL keeps the established stepped geometry. */
            const skin = roofSkin();
            /* Zelená strecha nie je presklenie: hore je vegetácia, dole
               hliníkový plech. Sklo ostáva východiskom, lebo je v cenníku
               prvé (MODEL 1). */
            const green = !!skin && skin.id === 'green';
            const glass = model().glazed === true && !green;
            /* Soltec kryje strechu ISO panelom — hladká doska. Koverta má
               trapézový profil, ktorý je zdola vlnitý. */
            const trapez = model().roofSheet === 'trapez' && !glass && !green;
            const roofFinish = ROOF_FINISHES[state.roofFinish] || ROOF_FINISHES[0];
            const sMax = loadKg() >= 240 ? 300 : (loadKg() >= 160 ? 600 : 1200);
            const bays = Math.max(3, Math.min(28, Math.ceil((inX1 - inX0) / sMax)));
            const step = (inX1 - inX0) / bays;
            const skinTop = green ? skin.topHex : glass ? 'rgba(203,222,231,.46)' : roofFinish.topHex;
            const skinLow = green ? skin.bottomHex : glass ? 'rgba(219,233,239,.34)' : roofFinish.bottomHex;
            /* Vegetácia je súvislá plocha, nie tabule — škáry sa na nej nekreslia
               ako pri paneloch, len sa zľahka odtieňujú, aby plocha nebola plochá. */
            const seamTop = green ? shade(skin.topHex, -0.08) : glass ? shade(frame, 0.12) : shade(roofFinish.topHex, -0.24);
            const seamLow = green ? shade(skin.bottomHex, -0.12) : glass ? shade(frame, 0.24) : shade(roofFinish.bottomHex, -0.18);
            /* seams follow the panels where the model is built from them, and
               fall back to the bay division where it is not */
            const widths = roofPanels();
            const cuts = [];
            if (widths) {
              const run = widths.reduce((a, v) => a + v, 0);
              const k = (inX1 - inX0) / run;          // the deck is the length less the frame
              let at = inX0;
              widths.forEach((v) => { cuts.push([at, at + v * k]); at += v * k; });
            } else {
              for (let i = 0; i < bays; i++) cuts.push([inX0 + step * i, inX0 + step * (i + 1)]);
            }
            /* The F beams sit on the official panel-module boundaries. Their
               footprints are removed from the panel mesh, so painter sorting is
               never asked to hide intersecting solids. */
            const beamCenters = integratedFall
              ? [inX0].concat(cuts.slice(0, -1).map((c) => c[1]), [inX1])
              : Array.from({ length: bays + 1 }, (_, i) => inX0 + step * i);
            /* Profil pri kraji sa zarovnáva dovnútra rámu, takže sa vie posunúť
               zo svojho rozhrania. Keď tým dosadne na suseda, ostane medzi nimi
               pás užší než osem milimetrov, ten vypadne z výberu palúb a v
               streche je diera. Každý beh sa preto posúva až za koniec toho
               predchádzajúceho a ktorý by sa už nezmestil, sa nekreslí. */
            const beamRuns = [];
            beamCenters.forEach((center) => {
              let a = Math.min(inX1 - rw, Math.max(inX0, center - rw / 2));
              const pred = beamRuns[beamRuns.length - 1];
              if (pred && a < pred.b + 10) a = pred.b + 10;
              if (a + rw > inX1 + 0.5) return;
              beamRuns.push({ a: a, b: a + rw, center: a + rw / 2 });
            });
            if (beamRuns.length) {
              const koniec = beamRuns[beamRuns.length - 1];
              if (koniec.b < inX1 - 10) { koniec.a = inX1 - rw; koniec.b = inX1; koniec.center = inX1 - rw / 2; }
            }

            /* Priečny profil. Soltec má jeden hliníkový obdĺžnik. Koverta má
               pod strechou dva oceľové C profily zoskrutkované chrbtami k sebe
               — na fotke podhľadu to je jeden tmavý nosník so škárou v strede
               podhľadu a s otvorenou stranou každého céčka von, takže medzi
               pásnicami je stojina zapustená. Kreslí sa to tak, ako to je:
               dve polovice vedľa seba a na vonkajšej strane každej z nich
               zapustená stojina medzi hornou a dolnou pásnicou. */
            const twinC = model().secTwinC === true;
            const drawSec = (x0, x1, zTop, hex) => {
              const w = x1 - x0;
              if (!twinC || w < 24) {
                boxFaces(x0, inY0, zTop - rd, w, inY1 - inY0, rd, hex, ['-y', '+y']);
                return;
              }
              const half = w / 2;
              const fl = Math.max(3, Math.round(rd * 0.16));    // pásnica
              const rec = Math.max(2, Math.round(half * 0.42)); // ako hlboko sedí stojina
              const zB = zTop - rd, zT = zTop;
              const webHex = shade(hex, -0.20);
              [[x0, x0 + half, -1], [x0 + half, x1, 1]].forEach((c) => {
                const a = c[0], b = c[1], dir = c[2];
                const outX = dir < 0 ? a : b;
                const inX = outX + rec * dir * -1;
                boxFaces(a, inY0, zB, b - a, inY1 - inY0, rd, hex,
                         ['-y', '+y', dir < 0 ? '-x' : '+x']);
                const n = [dir, 0, 0];
                const face = (zA, zB2, x) => quad(
                  [[x, inY0, zA], [x, inY1, zA], [x, inY1, zB2], [x, inY0, zB2]],
                  hex, { normal: n, cull: true });
                face(zT - fl, zT, outX);            // horná pásnica
                face(zB, zB + fl, outX);            // dolná pásnica
                // stojina, zapustená medzi pásnicami
                quad([[inX, inY0, zB + fl], [inX, inY1, zB + fl], [inX, inY1, zT - fl], [inX, inY0, zT - fl]],
                     webHex, { normal: n, cull: true });
                // vnútorné líca pásnic, aby céčko malo hĺbku
                quad([[outX, inY0, zT - fl], [outX, inY1, zT - fl], [inX, inY1, zT - fl], [inX, inY0, zT - fl]],
                     shade(hex, -0.10), { normal: [0, 0, -1], cull: true });
                quad([[outX, inY0, zB + fl], [inX, inY0, zB + fl], [inX, inY1, zB + fl], [outX, inY1, zB + fl]],
                     shade(hex, 0.05), { normal: [0, 0, 1], cull: true });
              });
            };

            {
              /* Secondary members must not pop in/out at the camera/roof
                 boundary. They always exist; the roof and BSP decide whether
                 they are visible from the current view. */
              const lit = state.ledSet && state.ledSet.on;
              /* Toľko pásikov a tak dlhých, koľko si zákazník vybral. */
              const ledKs = Math.min(beamRuns.length, Math.max(1, (state.ledSet || {}).qty || 1));
              const ledDl = [500, 1000, 1500][(state.ledSet || {}).len == null ? 1 : state.ledSet.len] || 1000;
              const ledNosniky = new Set();
              if (lit) for (let q = 0; q < ledKs; q++) ledNosniky.add(Math.round(((beamRuns.length - 1) * (q + 0.5)) / ledKs));
              beamRuns.forEach((run, poradie) => {
                const z = integratedFall ? integratedSecTop : secTop(run.center);
                drawSec(run.a, run.b, z, model().secHex || frame);
                if (!ledNosniky.has(poradie)) return;
                const os = (run.a + run.b) / 2, stred = (inY0 + inY1) / 2;
                const pol = Math.min((inY1 - inY0) / 2 - 40, ledDl / 2);
                const podStrop = state.ceiling !== 'none' && ceilingOptions().length
                  ? Math.max(bz + 2, z - rd - (state.ceiling === 'wood' ? 20 : 30)) : z - rd;
                ledRect(os - 10, os + 10, stred - pol, stred + pol, podStrop);
              });
            }

            /* ISO panel sa kladie po tabuliach a spoje sú vidieť. Trapézový
               plech beží po spáde v jednom kuse od hrebeňa po odkvap, takže
               priečna škára každý meter by naň nepatrila. */
            const panelCuts = (trapez || slSendvic)
              ? [[inX0, inX1]]
              : (integratedFall
                ? beamRuns.slice(0, -1).map((run, i) => [run.b + 2, beamRuns[i + 1].a - 2]).filter((c) => c[1] - c[0] > 8)
                : cuts);
            const edgeHex = green ? shade(skin.bottomHex, -0.16)
              : glass ? shade(frame, 0.10) : shade(roofFinish.bottomHex, -0.16);
            panelCuts.forEach((c, ci) => {
              const a = c[0], b = c[1];
              const pane = glass ? { raw: true, bias: ON_SKIN } : { bias: integratedFall ? -20 : -600 };
              /* Zeleň nie je náter: jeden odtieň cez celú strechu z nej spraví
                 biliardové súkno. Systém sa kladie po pásoch, tak sa pás od pásu
                 zľahka odlišuje — toľko, aby plocha žila, nie aby sa pruhovala. */
              const topHex = green ? shade(skinTop, ((ci % 3) - 1) * 0.05) : skinTop;
              quad([[a, inY0, panelTopZ(a, inY0)], [b, inY0, panelTopZ(b, inY0)],
                    [b, inY1, panelTopZ(b, inY1)], [a, inY1, panelTopZ(a, inY1)]], topHex,
                   Object.assign({ cull: true, edgeHex: seamTop }, pane));
              quad([[a, inY1, panelBottomZ(a, inY1)], [b, inY1, panelBottomZ(b, inY1)],
                    [b, inY0, panelBottomZ(b, inY0)], [a, inY0, panelBottomZ(a, inY0)]], skinLow,
                   Object.assign({ cull: true, edgeHex: seamLow }, pane));
              // Powder-coat response comes from the face lighting. Coplanar
              // painted sheen bands caused view-dependent depth interference.
              /* Trapézový profil Koverta. Podhľad nie je hladká doska — na
                 fotkách zdola je vidno vlnu, ktorá beží po spáde, teda pozdĺž
                 dĺžky, a priečne väznice ju krížia. Rebrá sa kreslia ako pásy
                 pri konštantnom y cez celé pole, takže idú presne po spáde. */
              if (trapez) {
                const savedRib = layer;
                layer = roofBase + (fromAbove ? ON_SKIN : -ON_SKIN);
                const pitchY = 205;                       // rozteč vlny
                const n = Math.max(4, Math.min(90, Math.round((inY1 - inY0) / pitchY)));
                const step = (inY1 - inY0) / n;
                for (let i = 0; i < n; i++) {
                  const ya = inY0 + step * i;
                  const yb = ya + step * 0.46;            // hrebeň vlny
                  const zAt = fromAbove ? panelTopZ : panelBottomZ;
                  quad([[a, ya, zAt(a, ya)], [b, ya, zAt(b, ya)],
                        [b, yb, zAt(b, yb)], [a, yb, zAt(a, yb)]],
                       fromAbove ? 'rgba(255,255,255,.10)' : 'rgba(12,14,16,.16)',
                       { normal: [0, 0, fromAbove ? 1 : -1], raw: true, edge: false, fit: false });
                  const yc = ya + step * 0.46, yd = ya + step * 0.62;
                  quad([[a, yc, zAt(a, yc)], [b, yc, zAt(b, yc)],
                        [b, yd, zAt(b, yd)], [a, yd, zAt(a, yd)]],
                       fromAbove ? 'rgba(14,16,18,.13)' : 'rgba(255,255,255,.10)',
                       { normal: [0, 0, fromAbove ? 1 : -1], raw: true, edge: false, fit: false });
                }
                layer = savedRib;
              }
              if (integratedFall) {
                const edge = { cull: true, edge: false, bias: -20 };
                quad([[a,inY0,panelTopZ(a,inY0)],[b,inY0,panelTopZ(b,inY0)],
                      [b,inY0,panelBottomZ(b,inY0)],[a,inY0,panelBottomZ(a,inY0)]], edgeHex, Object.assign({ normal:[0,-1,0] }, edge));
                quad([[a,inY1,panelBottomZ(a,inY1)],[b,inY1,panelBottomZ(b,inY1)],
                      [b,inY1,panelTopZ(b,inY1)],[a,inY1,panelTopZ(a,inY1)]], edgeHex, Object.assign({ normal:[0,1,0] }, edge));
                quad([[a,inY0,panelBottomZ(a,inY0)],[a,inY1,panelBottomZ(a,inY1)],
                      [a,inY1,panelTopZ(a,inY1)],[a,inY0,panelTopZ(a,inY0)]], edgeHex, Object.assign({ normal:[-1,0,0] }, edge));
                quad([[b,inY0,panelTopZ(b,inY0)],[b,inY1,panelTopZ(b,inY1)],
                      [b,inY1,panelBottomZ(b,inY1)],[b,inY0,panelBottomZ(b,inY0)]], edgeHex, Object.assign({ normal:[1,0,0] }, edge));
              }
            });
            /* SL roofs are assembled from adjacent ISO panels. SVG strokes used
               to hint at those joints, but WebGL renders only faces, so the
               roof became one perfectly clean slab. Give every internal SL
               boundary a narrow physical joint on both skins. */
            if (slSendvic && !green) {
              /* Vlny sendvičového panela: lichobežník 40 mm vysoký, dolu
                 70 mm a hore 28 mm široký, rozteč 333 mm (tri vlny na metrový
                 modul). Bežia od konca po koniec, kolmo na priečne profily. */
              const pitch = 333, bh = 35, th = 14;
              const n = Math.max(3, Math.round((inY1 - inY0) / pitch));
              const krok = (inY1 - inY0) / n;
              const vrch = roofFinish.topHex, bok = shade(roofFinish.topHex, -0.12), bok2 = shade(roofFinish.topHex, 0.06);
              const nl = Math.hypot(RIB, bh - th);
              for (let i = 0; i < n; i++) {
                const yc = inY0 + krok * (i + 0.5);
                const ya = yc - bh, yb = yc + bh, yt0 = yc - th, yt1 = yc + th;
                const zb = (x, y) => panelTopZ(x, y), zt = (x, y) => panelTopZ(x, y) + RIB;
                quad([[inX0, yt0, zt(inX0, yt0)], [inX1, yt0, zt(inX1, yt0)], [inX1, yt1, zt(inX1, yt1)], [inX0, yt1, zt(inX0, yt1)]],
                     vrch, { cull: true, bias: -600, edge: false });
                quad([[inX0, ya, zb(inX0, ya)], [inX1, ya, zb(inX1, ya)], [inX1, yt0, zt(inX1, yt0)], [inX0, yt0, zt(inX0, yt0)]],
                     bok, { normal: [0, -RIB / nl, (bh - th) / nl], cull: true, bias: -600, edge: false });
                quad([[inX0, yt1, zt(inX0, yt1)], [inX1, yt1, zt(inX1, yt1)], [inX1, yb, zb(inX1, yb)], [inX0, yb, zb(inX0, yb)]],
                     bok2, { normal: [0, RIB / nl, (bh - th) / nl], cull: true, bias: -600, edge: false });
                [[inX0, -1], [inX1, 1]].forEach(([x, d]) => {
                  const pts = [[x, ya, zb(x, ya)], [x, yt0, zt(x, yt0)], [x, yt1, zt(x, yt1)], [x, yb, zb(x, yb)]];
                  quad(d < 0 ? pts.reverse() : pts, shade(vrch, -0.18), { normal: [d, 0, 0], cull: true, bias: -600, edge: false });
                });
              }
              canvas.dataset.panelSeamCount = '0';
              canvas.dataset.panelRibCount = String(n);
            } else if (/^SL/i.test(String(state.model)) && !trapez && !glass) {
              const boundaries = cuts.slice(0, -1).map((cut) => cut[1]);
              const halfJoint = 3;
              boundaries.forEach((x) => {
                const a = Math.max(inX0, x - halfJoint);
                const b = Math.min(inX1, x + halfJoint);
                quad([[a, inY0, panelTopZ(a, inY0) + 0.8], [b, inY0, panelTopZ(b, inY0) + 0.8],
                      [b, inY1, panelTopZ(b, inY1) + 0.8], [a, inY1, panelTopZ(a, inY1) + 0.8]],
                     seamTop, { normal: [0, 0, 1], cull: true, raw: true, edge: false, fit: false });
                quad([[a, inY1, panelBottomZ(a, inY1) - 0.8], [b, inY1, panelBottomZ(b, inY1) - 0.8],
                      [b, inY0, panelBottomZ(b, inY0) - 0.8], [a, inY0, panelBottomZ(a, inY0) - 0.8]],
                     seamLow, { normal: [0, 0, -1], cull: true, raw: true, edge: false, fit: false });
              });
              canvas.dataset.panelSeamCount = String(boundaries.length);
            }
            /* the four edges of the slab, so it is a solid and not two sheets */
            if (!integratedFall) {
              quad([[inX0,inY0,panelTopZ(inX0,inY0)],[inX1,inY0,panelTopZ(inX1,inY0)],[inX1,inY0,panelBottomZ(inX1,inY0)],[inX0,inY0,panelBottomZ(inX0,inY0)]], edgeHex, { normal:[0,-1,0], cull:true, edge:false, bias:-600 });
              quad([[inX0,inY1,panelBottomZ(inX0,inY1)],[inX1,inY1,panelBottomZ(inX1,inY1)],[inX1,inY1,panelTopZ(inX1,inY1)],[inX0,inY1,panelTopZ(inX0,inY1)]], edgeHex, { normal:[0,1,0], cull:true, edge:false, bias:-600 });
              quad([[inX0,inY0,panelBottomZ(inX0,inY0)],[inX0,inY1,panelBottomZ(inX0,inY1)],[inX0,inY1,panelTopZ(inX0,inY1)],[inX0,inY0,panelTopZ(inX0,inY0)]], edgeHex, { normal:[-1,0,0], cull:true, edge:false, bias:-600 });
              quad([[inX1,inY0,panelTopZ(inX1,inY0)],[inX1,inY1,panelTopZ(inX1,inY1)],[inX1,inY1,panelBottomZ(inX1,inY1)],[inX1,inY0,panelBottomZ(inX1,inY0)]], edgeHex, { normal:[1,0,0], cull:true, edge:false, bias:-600 });
            }

            /* ISO panel má na spodku jemné pozdĺžne drážky (fotky realizácií):
               pri F bežia rovnobežne s nosníkmi, pri SL kolmo na ne. */
            const strop = state.ceiling !== 'none' && ceilingOptions().length > 0;
            if (!glass && !trapez && !strop) {
              const dr = shade(roofFinish.bottomHex, -0.22);
              const pas = (xa, xb, ya, yb) => {
                const z = (x, y) => panelBottomZ(x, y) - 0.8;
                quad([[xa, yb, z(xa, yb)], [xb, yb, z(xb, yb)], [xb, ya, z(xb, ya)], [xa, ya, z(xa, ya)]], dr,
                     { normal: [0, 0, -1], cull: true, edge: false, fit: false });
              };
              const sirka = (k) => (k % 10 === 0 ? 8 : 4);
              if (slSendvic) {
                for (let y = inY0 + 100, k = 1; y < inY1 - 30; y += 100, k++) pas(inX0, inX1, y, y + sirka(k));
              } else {
                for (let x = inX0 + 100, k = 1; x < inX1 - 30; x += 100, k++) {
                  if (!beamRuns.some((n) => x + 6 > n.a && x < n.b)) pas(x, x + sirka(k), inY0, inY1);
                }
              }
            }
            /* Dekoratívny strop (cenník str. 96 – 97): smrekovec 20 × 70 mm
               s medzerou 20 mm alebo ALU lišta 30 × 50 mm s medzerou 30 mm.
               Lamely bežia cez kratšiu stranu a zakryjú nosníky. */
            if (strop) {
              const drevo = state.ceiling === 'wood';
              const ls = drevo ? 70 : 50, lh = drevo ? 20 : 30, krokS = ls + (drevo ? 20 : 30);
              const zs = Math.max(bz + 2, Math.min(...beamRuns.map((n) => (integratedFall ? integratedSecTop : secTop(n.center)) - rd)) - lh);
              const poX = (inX1 - inX0) >= (inY1 - inY0);
              const od = poX ? inX0 : inY0, po = poX ? inX1 : inY1;
              const n = Math.max(1, Math.floor((po - od + krokS - ls) / krokS)), kus = (po - od - ls) / Math.max(1, n - 1);
              for (let i = 0; i < n; i++) {
                const u = od + kus * i, ton = drevo ? boardTone(i, '#d1af86') : frame;
                if (poX) boxFaces(u, inY0, zs, ls, inY1 - inY0, lh, ton, ['-y', '+y'], SHAFT);
                else boxFaces(inX0, u, zs, inX1 - inX0, ls, lh, ton, ['-x', '+x'], SHAFT);
              }
            }

          } else {
            mitreRing(0, 0, L, W, bz, post, beam, frame);
            layer = roofBase;

            /* LED recessed in the frame, seen when you look up at the pergola */


            const n = (model().lamellas || [])[state.length] || Math.max(4, Math.round((L - 2 * post) / 183));
            const i0 = post, i1 = L - post;
            const pitch = (i1 - i0) / n;
            const blade = louverSize();
            const bladeW = blade.w;                      // "lamela 200" or "lamela 270"
            const ang = louverAngle(beam, bladeW, state.louverT);
            const y0 = post, y1 = W - post;
            const lap = 30;   // blades tuck under the rails rather than butting them
            /* Lamela je tuhé teleso: jej fyzická šírka sa počas pohybu
               nesmie meniť. Zvyšok šírky nad roztečou je pevný tesniaci
               podklad pod susednou lamelou, nie plocha, ktorá sa podľa uhla
               rozťahuje a sťahuje. Tak zostane profil v každom snímku rovnaký
               a pri zatvorení nevznikne veľký koplanárny prekryv. */
            const fullHalf = bladeW / 2;
            const overlap = Math.max(0, bladeW - Math.min(bladeW, pitch));
            const topLeadS = -fullHalf + overlap;
            const bladeUx = Math.cos(ang), bladeUz = Math.sin(ang);
            const dx = fullHalf * bladeUx, dz = fullHalf * bladeUz;
            /* The roof plane finishes level with the top of the frame at every
               position - that edge is the line the eye reads as the roof. Shut,
               the blades lie flat and overlap by the 17 mm the pitch leaves
               over, which is the seal; there is no separate closed state to
               jump to, it is simply this one at nought degrees. */
            /* Zavretá strecha končila presne v rovine s hornou hranou rámu.
               Vyzerá to správne, ale po celom obvode, kde konce lamiel dosadajú
               na rám, tým ležia dve plochy v tej istej výške — a hĺbková pamäť
               pri každom pootočení kamery vyberie inú. To je ten tancujúci
               obrys na zavretej pergole. Merané deviatimi krokmi po 0,0008 rad:
               v rovine skákalo 677 pixelov hore-dolu, o 0,8 mm nižšie ani
               jeden. Osem desatín milimetra je menej než hrúbka náteru a na
               2,5 m vysokom modeli to nikto neuvidí; rám ale vyhráva vždy. */
            const t = blade.t;                     // blade thickness, along its own normal
            /* Lamela sa drží tak vysoko v ráme, ako jej dovolí jej vlastný
               rozkyv. Zatvorená je preto zarovno s rámom, otvorená sa stiahne
               dovnútra a zhora ostane vidieť celý profil.

               Jedna pevná os to nedokáže ani jedno, ani druhé. Keby sedela
               hore, otvorená lamela by z rámu vyčnievala a prekrývala ho -
               tak to vyzeralo predtým. Keby sedela v strede, zatvorená strecha
               by bola o pol rámu ponorená - tak to vyzeralo potom. Lamela má
               pritom v každom uhle inú výšku: naplocho je vysoká hrúbku,
               natočená (šírka · sínus). Stred sa preto posadí presne o polovicu
               tej výšky pod hornú hranu rámu a drží sa jej po celý rozsah.

               Tých 0,8 mm pod hranou je odstup, ktorý zabráni tancujúcemu
               obrysu: v presne rovnakej výške má hĺbková pamäť na výber a pri
               každom pootočení kamery vyberie inú plochu. Merané deviatimi
               krokmi po 0,0008 rad: v rovine skákalo 677 pixelov, o 0,8 mm
               nižšie ani jeden. Je to menej než hrúbka náteru. */
            const halfSwing = fullHalf * Math.abs(bladeUz) + (t / 2) * Math.abs(bladeUx);
            const mid = bz + beam - halfSwing - 0.8;
            const ox = t * bladeUz, oz = -t * bladeUx;
            /* Which blades carry a strip, and how long each one is. The strip is
               recessed into the underside of the blade, so it is only ever seen
               from below - the same rule the panel roof uses. Without it the
               glow was drawn over the top of the blades as well. */
            const ledOn = state.ledSet && state.ledSet.on;
            const ledQty = Math.min(n, Math.max(1, (state.ledSet || {}).qty || 1));
            const ledLen = [500, 1000, 1500][(state.ledSet || {}).len == null ? 1 : state.ledSet.len] || 1000;
            const ledLit = new Set();
            if (ledOn) for (let q = 0; q < ledQty; q++) ledLit.add(Math.round(((n - 1) * (q + 0.5)) / ledQty));

              const skin = Math.min(2.5, t * 0.08);
              const left = -fullHalf;
              const bodyEnd = fullHalf - Math.max(17, overlap) - 2;
              const shoulder0 = left + bladeW * 0.31;
              const shoulder1 = left + bladeW * (bladeW > 250 ? 0.42 : 0.45);
              /* Zatvorená strecha má zhora ukázať na každej lamele dve časti:
                 dlhé horné líce a pri spoji kratší prúžok posadený nižšie, cez
                 ktorý susedná lamela presahuje. Kým ležali obe v rovine 0,
                 splynuli do jednej plochy a zhora bola strecha bez členenia.
                 Krycia rovina lamely zostáva na 0, znižuje sa iba ten prúžok. */
              const lipEnd = left + Math.max(skin * 7, bladeW * 0.11);
              const lipZ = -Math.max(4, t * 0.16);
              const lipNotch = lipZ - Math.max(1.5, skin * 0.8);
              /* Odvodňovací žľab na vrchu lamely bol vyfrézovaný takmer cez celú
                 hrúbku: dno na -t+skin nechalo pod sebou 2 mm materiálu, takže
                 pri otvorenej streche vyzerala lamela z boku ako tenký plech.
                 Skutočný profil má plytký kanál a pod ním plné telo. */
              const troughZ = -Math.min(t * 0.32, 9);
              const sharpProfile = [
                [left,-t],[bodyEnd,-t],[bodyEnd+3,-skin],
                [fullHalf,-skin],[fullHalf,0],[shoulder1,0],
                [shoulder0,troughZ],[left+skin*2,troughZ],
                [left+skin*3,lipNotch],[lipEnd,lipNotch],
                [lipEnd,lipZ],[left+skin,lipZ]
              ];
              // Small formed edge radius, shared by every blade and angle.
              const profile = [];
              sharpProfile.forEach((b,j) => {
                const a=sharpProfile[(j+sharpProfile.length-1)%sharpProfile.length], c=sharpProfile[(j+1)%sharpProfile.length];
                const ab=Math.hypot(a[0]-b[0],a[1]-b[1]), cb=Math.hypot(c[0]-b[0],c[1]-b[1]);
                const r=Math.min(0.65,ab*.2,cb*.2);
                const A=[b[0]+(a[0]-b[0])*r/ab,b[1]+(a[1]-b[1])*r/ab];
                const C=[b[0]+(c[0]-b[0])*r/cb,b[1]+(c[1]-b[1])*r/cb];
                for(const f of [0,0.5,1])profile.push([(1-f)*(1-f)*A[0]+2*f*(1-f)*b[0]+f*f*C[0],(1-f)*(1-f)*A[1]+2*f*(1-f)*b[1]+f*f*C[1]]);
              });
              // Triangulate the non-convex end cover without filling its trough.
              const remaining=profile.map((_,j)=>j), caps=[];
              const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
              for(let guard=0;remaining.length>3 && guard<100;guard++) {
                let found=false;
                for(let j=0;j<remaining.length;j++) {
                  const a=remaining[(j+remaining.length-1)%remaining.length],b=remaining[j],c=remaining[(j+1)%remaining.length];
                  if(cross(profile[a],profile[b],profile[c])<=1e-8)continue;
                  const inside=remaining.some(k=>k!==a&&k!==b&&k!==c&&cross(profile[a],profile[b],profile[k])>=-1e-8&&cross(profile[b],profile[c],profile[k])>=-1e-8&&cross(profile[c],profile[a],profile[k])>=-1e-8);
                  if(inside)continue;
                  caps.push([a,b,c]);remaining.splice(j,1);found=true;break;
                }
                if(!found)break;
              }
              if(remaining.length===3)caps.push(remaining.slice());

            for (let i = 0; i < n; i++) {
              const x = i0 + pitch * (i + 0.5);
              /* Zatvorená strecha sa prekrýva o 17 mm tesnenia, ale všetky
                 lamely ležali na tej istej výške, takže sa v tom prekryve ich
                 horné plochy kryli presne. Hĺbková pamäť potom nemá podľa čoho
                 rozhodnúť, ktorá je navrchu, a pri každom pootočení kamery
                 vyhrá iná — celá strecha „tancuje". Merané pri deviatich
                 krokoch po 0,0008 rad: 1 126 pixelov skákalo hore-dolu, kým pri
                 otvorených lamelách nula.
                 Susedia sa preto striedajú o pol milimetra. Skutočná lamela
                 tiež jedným okrajom leží na susedovi; striedanie je oproti
                 stálemu prekladaniu to, čo nenakloní celú strechu (dvadsaťsedem
                 lamiel po pol milimetra by bolo vyše centimetra). Pol milimetra
                 je pod hrúbkou plechu aj pod veľkosťou pixela, takže na obraze
                 nie je čo vidieť — len prekryv prestane byť nerozhodný. */
              const midI = mid;
              const fullAX = x - dx, fullAZ = midI - dz;
              const aX = x + topLeadS * bladeUx, aZ = midI + topLeadS * bladeUz;
              const bX = x + dx, bZ = midI + dz;
              // One rigid, closed extrusion, one powder-coat material. A
              // recessed tongue seals the neighbour without coplanar bottoms.
              const P = (u, z, y) => [x + u * bladeUx - z * bladeUz, y, midI + u * bladeUz + z * bladeUx];
              // Soltec S section: a full-depth box, sloped shoulder, low
              // drainage trough and overlapping sealing lip (200/28 drawing).
              for(let j=0;j<profile.length;j++) {
                const A=profile[j], B=profile[(j+1)%profile.length];
                const pts=[P(A[0],A[1],y0-lap),P(A[0],A[1],y1+lap),P(B[0],B[1],y1+lap),P(B[0],B[1],y0-lap)];
                /* Spoj medzi lamelami. Stupienok z tela na tesniaci jazyk je
                   jediné miesto, kde na seba susedné lamely dosadajú, a pri
                   zatvorenej streche má byť zdola vidieť práve túto jednu
                   čiaru. Materiál ani farba sa nemenia — do zapusteného kúta
                   spoja len dopadá menej svetla, rovnako ako do kanála
                   trapézového podhľadu. */
                const um = (A[0] + B[0]) / 2;
                const spoj = um > bodyEnd - 1 && um < bodyEnd + 4;
                quad(pts,spoj?shade(louv,-0.20):louv,{normal:faceNormal(pts),edge:false,cull:false});
              }
              for(const [y,ny] of [[y0-lap,-1],[y1+lap,1]])caps.forEach(ids=>quad(ids.map(j=>P(profile[j][0],profile[j][1],y)),louv,{normal:[0,ny,0],edge:false,cull:false}));

              /* the strip lies in the underside of this blade, along it, so it
                 tilts with the blade instead of floating at a fixed height */
              if (ledLit.has(i)) {
                const cx = x + (t + 0.8) * bladeUz, cz = mid - (t + 0.8) * bladeUx;
                const yc = (y0 + y1) / 2, hy = Math.min((y1 - y0) / 2 - 30, ledLen / 2);
                const strip = (w, fill, bias, gap = 0) => quad([
                  [cx + gap * bladeUz - bladeUx * w, yc - hy, cz - gap * bladeUx - bladeUz * w], [cx + gap * bladeUz + bladeUx * w, yc - hy, cz - gap * bladeUx + bladeUz * w],
                  [cx + gap * bladeUz + bladeUx * w, yc + hy, cz - gap * bladeUx + bladeUz * w], [cx + gap * bladeUz - bladeUx * w, yc + hy, cz - gap * bladeUx - bladeUz * w]
                ], fill, { normal: [bladeUz, 0, -bladeUx], cull: true, edge: false, bias: bias });
                strip(14, LED_PROFIL, 396, 0.4);
                strip(10, LED_KRYT, 400, 1.2);
              }
            }

          }

            cachedGeometry = { key: geometryKey, faces: rawFaces, sceneryObstacles, accessories: lastKvAccessoryGeometry };
            geometryPamat.set(geometryKey, cachedGeometry);
            while (geometryPamat.size > 8) geometryPamat.delete(geometryPamat.keys().next().value);
          }
          layer = 0;

          if (sceneLife) {
            /* Dážď potrebuje skutočnú strechu, nie vodorovnú rovinu: rozteč a
               krytie lamely podľa jej uhla, pásmo lamiel medzi stĺpmi (mimo
               neho je plný rám) a stúpanie pultovej roviny. Rovnaké čísla
               kreslia lamely aj rám o pár riadkov vyššie. */
            const bladeW = panelRoof ? 200 : louverSize().w;
            const lamels = (model().lamellas || [])[state.length] || Math.max(4, Math.round((L - 2 * post) / 183));
            const ang = panelRoof ? 0 : louverAngle(beam, bladeW, state.louverT);
            sceneLife.prepare({
              L,W,H,post,boxDepth:boxDepthMM(),az:view.az,el:view.el,
              kv:Boolean(model().kvGeom),panelRoof,louverT:state.louverT,
              louverAngle:ang,bladeWidth:bladeW,
              pitch:panelRoof?183:(L-2*post)/lamels,
              /* Krytie je priemet lamely do pôdorysu. Zatvorená kryje celú
                 šírku, otvorená len jej kosínus — presne tou medzerou padá
                 dážď na zem. */
              cover:panelRoof?Infinity:bladeW*Math.cos(ang),
              /* Kam strecha tečie. F170 a F240 majú spád zabudovaný naprieč
                 šírkou pri vodorovnom ráme, SL ho má priznaný po dĺžke. Bez
                 tejto informácie kreslila scéna vodu na F-kach naprieč spádu,
                 teda do kopca. */
              drain:{axis:integratedFall?'y':'x',
                high:integratedFall?post:0,
                low:integratedFall?W-post:L,
                drop:(integratedFall||fallShown)?fall:0},
              louverZone:panelRoof?null:{x0:post,x1:L-post,y0:post,y1:W-post},
              roofZ:H+beam,roofRise:(fallShown&&panelRoof?fall:0),
              renderer:canvas.dataset.renderer||'',
              weatherSolids, obstacles:sceneryObstacles, weatherKey:JSON.stringify(state),
              drainage:lastKvAccessoryGeometry
            });
          }
          // fit and paint
          const boxW = canvas.clientWidth || 900;
          const boxH = canvas.clientHeight || 675;
          const VW = 1000;
          const VH = Math.max(420, Math.round(VW * (boxH / Math.max(1, boxW))));
          canvas.setAttribute('viewBox', '0 0 ' + VW + ' ' + VH);
          /* Okraj okolo modelu bol 8 % kratšej strany na každú stranu, teda
             takmer pätina plátna na prázdno. Model tým ostal malý v scéne a
             ovládanie sa presunulo naň, takže miesto navyše už netreba
             nechávať. */
          const pad = Math.round(Math.min(VW, VH) * 0.035);
          /* Na počítači leží pri spodku scény pás s pohľadmi (20 + 56 px).
             Model sa preto stredí do priestoru nad ním, aby päta predného
             stĺpa neskončila pod tlačidlami. Na telefóne cez spodok scény
             presahuje zaoblený panel s krokmi (asi 18 px). */
          const padDole = pad + Math.round((boxW >= 640 && boxH >= 480 ? 72 : 20) * VW / Math.max(1, boxW));
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          // Fit a stable assembly envelope, including the full louver sweep.
          // Rotating blades must never zoom or recenter the whole structure.
          const fitTop = H + beam + (panelRoof ? fall : louverSize().w / 2);
          /* Rezerva okolo obálky drží v zábere aj to, čo z konštrukcie
             vystupuje — koleno zvodu vedľa stĺpa je z nej najďalej. 180 mm
             bolo na to zbytočne veľa. */
          const fitPad = 100;
          [-fitPad, L + fitPad].forEach(x => [-fitPad, W + fitPad].forEach(y => [0, fitTop].forEach(z => {
            const q = cam(x, y, z);
            minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
            minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
          })));
          /* The soft shadow is part of the visible composition. Fitting only
             the steel envelope clipped it in fullscreen and made the shelter
             sit optically too high in its viewport. */
          {
            const shadowGrow = 40 + 10 * (overcast ? 42 : 26);
            const fitShadowSoft = overcast ? 0.16 : 1;
            const fitShadowX = 0.22 * H * (-KEY[0] / KEY[2]) * fitShadowSoft;
            const fitShadowY = 0.22 * H * (-KEY[1] / KEY[2]) * fitShadowSoft;
            [-shadowGrow + fitShadowX, L + shadowGrow + fitShadowX].forEach(x =>
              [-shadowGrow + fitShadowY, W + shadowGrow + fitShadowY].forEach(y => {
                const q = cam(x, y, 0);
                minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
                minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
              }));
          }
          const scale = manualZoom * Math.min((VW - pad * 2) / Math.max(1, maxX - minX), (VH - pad - padDole) / Math.max(1, maxY - minY));
          const ox = pad - minX * scale + ((VW - pad * 2) - (maxX - minX) * scale) / 2 + zoomPan.x*VW;
          const oy = pad - minY * scale + ((VH - pad - padDole) - (maxY - minY) * scale) / 2 + zoomPan.y*VH;

          {
            let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
            faces.forEach((f) => { if (f.bg || !Array.isArray(f.p)) return; f.p.forEach((q) => {
              const x = q.x * scale + ox, y = q.y * scale + oy;
              if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }); });
            modelBox = Number.isFinite(a) ? { x0: a, y0: b, x1: c, y1: d, VW, VH } : null;
          }
          try { if (window.SP_TEST) window.SP_TEST.project = (x, y, z) => { const q = cam(x, y, z); return { x: q.x * scale + ox, y: q.y * scale + oy }; }; } catch (e) {}
          const aboveDepth = view.el >= 0.9 ? 'zhora' : (view.el < 0 ? 'zdola' : 'zboku');
          canvas.setAttribute('aria-label', `${model().label || state.model}, ${widthMM()} krát ${lengthMM()} milimetrov, ${state.frameColor.name}, pohľad ${aboveDepth}`);
          const kameraOpis = {
            VW, VH, scale, ox, oy, DIST,
            target: [L / 2, W / 2, H / 2],
            smer: VIEWDIR,
            geometryKey,
            zamracene: overcast
          };
          if (paint3D(faces, kameraOpis)) {
            const stary = cfgRoot.querySelector('[data-sp-depth-canvas]');
            if (stary) stary.hidden = true;
            return;
          }
          const nove = cfgRoot.querySelector('[data-sp-render3d]');
          if (nove) nove.hidden = true;
          if (paintDepth(faces, { VW, VH, scale, ox, oy, DIST })) return;
          const depthSurface = cfgRoot.querySelector('[data-sp-depth-canvas]');
          if (depthSurface) depthSurface.hidden = true;
          canvas.dataset.renderer = 'svg-fallback';
          const g = svgEl('g', { 'shape-rendering': 'geometricPrecision' });
          const podklad = faces.filter((f) => f.bg);
          const stavba = faces.filter((f) => !f.bg);
          /* Raster seal for BSP-created edges inside opted-in Koverta roof
             facets. It explicitly rejects every edge that belongs to the root
             polygon, so no real roof perimeter, drainage opening or flashing
             silhouette can be painted over. */
          const pointOnSourceSegment = (point, a, b) => {
            const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
            const len2 = ux * ux + uy * uy + uz * uz;
            if (len2 <= BSP_EPS * BSP_EPS) return false;
            const vx = point[0] - a[0], vy = point[1] - a[1], vz = point[2] - a[2];
            const t = (vx * ux + vy * uy + vz * uz) / len2;
            if (t < -1e-10 || t > 1 + 1e-10) return false;
            const qx = a[0] + ux * t, qy = a[1] + uy * t, qz = a[2] + uz * t;
            return Math.hypot(point[0] - qx, point[1] - qy, point[2] - qz) <= BSP_EPS;
          };
          const edgeBelongsToSource = (a, b, source) => {
            if (!Array.isArray(source) || source.length < 3) return true;
            for (let i = 0; i < source.length; i++) {
              const u = source[i], v = source[(i + 1) % source.length];
              if (pointOnSourceSegment(a, u, v) && pointOnSourceSegment(b, u, v)) return true;
            }
            return false;
          };
          const internalSplitEdges = (f) => {
            if (!f.sealSplits || f.edge || !Array.isArray(f.sourceW)) return [];
            const out = [];
            for (let i = 0; i < f.w.length; i++) {
              const j = (i + 1) % f.w.length;
              if (!edgeBelongsToSource(f.w[i], f.w[j], f.sourceW)) out.push([f.p[i], f.p[j]]);
            }
            return out;
          };

          bspPaintOrder(podklad).concat(bspPaintOrder(stavba)).forEach((f) => {
            const pts = f.p.map((q) => (q.x * scale + ox).toFixed(2) + ',' + (q.y * scale + oy).toFixed(2)).join(' ');
            const a = { points: pts, fill: f.fill };
            /* Two anti-aliased faces sharing an edge leave a hairline of
               background between them. Stroking each face in its own colour
               closes it; the corner still reads, because the two sides are
               genuinely lit differently. */
            if (f.edge) { a.stroke = f.edgeCol; a['stroke-width'] = '0.7'; a['stroke-linejoin'] = 'round'; }
            if (f.seamless) a['shape-rendering'] = 'crispEdges';
            g.appendChild(svgEl('polygon', a));
            internalSplitEdges(f).forEach((edge) => {
              const u = edge[0], v = edge[1];
              g.appendChild(svgEl('line', {
                x1: (u.x * scale + ox).toFixed(2), y1: (u.y * scale + oy).toFixed(2),
                x2: (v.x * scale + ox).toFixed(2), y2: (v.y * scale + oy).toFixed(2),
                stroke: f.fill, 'stroke-width': '0.7', 'stroke-linecap': 'butt'
              }));
            });
          });
          /* A screen reader gets the configuration, not just "a visualisation". */
          const above = view.el >= 0.9 ? 'zhora' : (view.el < 0 ? 'zdola' : 'zboku');
          canvas.setAttribute('aria-label',
            `${model().label || state.model}, ${money.format(widthMM())} krát ${money.format(lengthMM())} milimetrov, ` +
            `${state.frameColor.name}, pohľad ${above}`);
          canvas.textContent = '';
          if (faces.some((f) => String(f.fill).indexOf(`url(#${meshPatternId})`) === 0)) {
            const defs = svgEl('defs', {});
            const pattern = svgEl('pattern', { id: meshPatternId, patternUnits: 'userSpaceOnUse', width: '14', height: '8' });
            const meshColor = shade(boxFillColor().hex, 0.30);
            pattern.appendChild(svgEl('rect', { width: '14', height: '8', fill: shade(boxFillColor().hex, -0.40) }));
            pattern.appendChild(svgEl('path', {
              d: 'M-7 4L0 0L7 4L0 8ZM7 4L14 0L21 4L14 8Z',
              fill: 'none', stroke: meshColor, 'stroke-width': '1.35', 'stroke-linejoin': 'round'
            }));
            defs.appendChild(pattern);
            canvas.appendChild(defs);
          }
          canvas.appendChild(g);
        };

        // Tests sample the actual raster, including the WebGL depth buffer.
        // Serialising a canvas element alone would silently export a blank image.
        if (window.SP_TEST) window.SP_TEST.exportSVG = () => {
          drawStage();
          /* Rastrová vrstva môže byť nová (3D) alebo doterajšia (hĺbkový
             maliar). Bez tejto vetvy vracal export prázdne SVG, lebo `canvas`
             je pri rastri len prázdna interakčná plocha. */
          const raster = (painter3D && painter3D.surface) || (depthPainter && depthPainter.surface);
          if (!raster) return new XMLSerializer().serializeToString(canvas);
          const vb = canvas.getAttribute('viewBox').split(' ').map(Number);
          const svg = svgEl('svg', { xmlns: 'http://www.w3.org/2000/svg', width: vb[2], height: vb[3], viewBox: canvas.getAttribute('viewBox') });
          svg.appendChild(svgEl('image', { width: vb[2], height: vb[3], href: raster.toDataURL('image/png') }));
          return new XMLSerializer().serializeToString(svg);
        };

        /* ------------------------------------------------------------ panel */
        const q = (sel) => cfgRoot.querySelector(sel);
        /* Čo model stojí pri rozmere, ktorý si zákazník práve nastavil, a či
           ten rozmer vôbec dosiahne. Cenník nie je obdĺžnik: najdlhšie dĺžky
           má F170 publikované len pre užšie šírky, takže „dosiahne" znamená,
           že bunka v tabuľke existuje, nie že sa rozmer zmestí do maxima. */
        const modelReach = (key, w = widthMM(), l = lengthMM()) => {
          const m = BIO.models[key];
          const zoznamL = m.lengths || [];
          const zoznamW = m.widths || null;
          const doL = zoznamL.length ? zoznamL[zoznamL.length - 1] : 0;
          const doW = zoznamW && zoznamW.length ? zoznamW[zoznamW.length - 1] : (m.width || 0);
          if (l > doL + 0.5 || w > doW + 0.5) return { ok: false, doW, doL };
          const li = dimensionBandIndex(zoznamL, l);
          const cap = Array.isArray(m.maxWidthAt) ? m.maxWidthAt[li] : null;
          if (cap && w > cap + 0.5) return { ok: false, doW: cap, doL };
          const wi = zoznamW ? dimensionBandIndex(zoznamW, w) : 0;
          const zat = m.loads || m.gridLoads;
          const zi = zat ? Math.max(0, Math.min(state.load, zat.length - 1)) : 0;
          let cena = null;
          try {
            cena = m.loads
              ? m.prices[String(m.loads[zi])][li]
              : (m.gridLoads ? m.prices[String(m.gridLoads[zi])][li][wi] : m.prices[li][wi]);
          } catch (e) { cena = null; }
          return { ok: true, doW, doL, cena: Number.isFinite(cena) ? cena : null };
        };
        /* Zmena krytiny nesmie potichu prepísať už vybraný pôdorys. */
        const krytinaDosiahne = (key) => {
          if (!key || key === state.model) return true;
          const m = BIO.models[key];
          const w = widthMM(), l = lengthMM();
          return modelReach(key).ok
            && w >= (m.widths ? m.widths[0] : m.width)
            && l >= m.lengths[0]
            && (!m.maxArea || w * l <= m.maxArea * 1000000);
        };
        /* Kým sa zákazník rozmeru nedotkol, na karte modelu stojí „od" a
           najnižšia cena modelu. Ukázať cenu otváracieho rozmeru by tvrdilo,
           že ho už niekto vybral. Po výbere rozmeru stojí cena pre ten rozmer. */
        let rozmerVybrany = false, otvaraciRozmer = '';
        /* Rozmer, ktorý si zákazník naozaj vybral. Model s pevnou šírkou
           (SL240 má 6 m) si ho prispôsobí, ale nesmie ho prepísať: ceny na
           kartách aj návrat k inému modelu idú z tohto rozmeru. */
        const chceny = { w: 0, l: 0 };
        const oznacRozmer = (isto, os) => {
          if (isto || widthMM() + 'x' + lengthMM() !== otvaraciRozmer) rozmerVybrany = true;
          if (os !== 'l') chceny.w = widthMM();
          if (os !== 'w') chceny.l = lengthMM();
        };
        /* Na nový model sa rozmer prenesie na najbližší katalógový, ktorý
           nie je menší — cena po kliknutí je potom tá istá ako na karte. */
        const prenesRozmer = () => {
          if (state.naMieru) return;
          const m = model();
          if (m.widths) state.widthValue = m.widths[dimensionBandIndex(m.widths, chceny.w)];
          state.lengthValue = m.lengths[dimensionBandIndex(m.lengths, chceny.l)];
        };
        const cenaOd = (key) => {
          let min = Infinity;
          const prejdi = (x) => {
            if (typeof x === 'number') { if (Number.isFinite(x) && x > 0 && x < min) min = x; }
            else if (x && typeof x === 'object') Object.keys(x).forEach((k) => prejdi(x[k]));
          };
          prejdi(BIO.models[key].prices);
          return Number.isFinite(min) ? min : null;
        };
        const cenaKarty = (key, r) => {
          if (!rozmerVybrany) {
            const od = cenaOd(key);
            return od != null ? `od ${money.format(od)} €` : 'cena na dopyt';
          }
          return r.ok && r.cena != null ? `${money.format(r.cena)} €`
            : r.ok ? 'cena na dopyt' : `max ${money.format(r.doW)} × ${money.format(r.doL)} mm`;
        };
        const buildModels = () => {
          const host = q('[data-sp-models]');
          /* Pri jedinom modeli krok s výberom modelu na stránke nie je. */
          if (!host) return;
          host.textContent = '';
          BIO.order.forEach((key) => {
            const m = BIO.models[key];
            const r = modelReach(key, chceny.w || undefined, chceny.l || undefined);
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.spModel = key;
            b.setAttribute('aria-pressed', String(key === state.model));
            /* Model, ktorý zvolený rozmer nedosiahne, sa neponúka ako rovnocenná
               možnosť. Nie je zakázaný — dá sa naň prepnúť a rozmer sa stiahne —
               ale musí byť vidieť, že to rozmer zmenší, inak si ho zákazník
               vyberie ako lacnejší a nevšimne si, že dostal menší prístrešok. */
            b.classList.toggle('is-short', rozmerVybrany && !r.ok);
            const cena = cenaKarty(key, r);
            b.innerHTML = `<strong>${m.label}</strong><small>${m.blurb}</small>`
              + `<span class="sp-modelgrid__cena">${cena}</span>`;
            host.appendChild(b);
          });
        };
        let placesBuilt = false;
        const buildPlaces = () => {
          const host = cfgRoot.querySelector('[data-sp-places]');
          if (!host) return;
          const ISO = (u, v, h) => [
            +(55 + u * 53.7 - v * 37.6).toFixed(1),
            +(44 + u * 31 + v * 21.7 - h).toFixed(1)
          ];
          const pts = (list) => list.map((q) => q.join(',')).join(' ');
          const ROOF = 28.5, WALL_TOP = 44.6, OVER_U = 0.08, OVER_V = 0.114;
          const wallFace = (side) => {
            if (side === 'rear' || side === 'front') {
              const v = side === 'rear' ? 0 : 1;
              return [ISO(-OVER_U, v, 0), ISO(1 + OVER_U, v, 0), ISO(1 + OVER_U, v, WALL_TOP), ISO(-OVER_U, v, WALL_TOP)];
            }
            const u = side === 'left' ? 0 : 1;
            return [ISO(u, -OVER_V, 0), ISO(u, 1 + OVER_V, 0), ISO(u, 1 + OVER_V, WALL_TOP), ISO(u, -OVER_V, WALL_TOP)];
          };
          const wallPoly = (q, light) => '<polygon points="' + pts(q) + '" fill="rgba(69,90,100,' + (light ? '.09' : '.13') + ')" stroke="#607d8b" stroke-width="1.2"/>';

          const sig = (q) => (q.walls || []).slice().sort().join('+') + (q.noPosts ? '|0' : '') + (q.freePosts ? '|f' : '') + (q.cantilever ? '|c' + q.cantilever : '');
          const drawn = {};
          FALLBACK_PLACEMENTS.forEach((q) => {
            const had = host.querySelector('[data-sp-place="' + q.id + '"] svg');
            if (had) drawn[sig(q)] = had.innerHTML;
          });

          const label = (pl) => '<span><b>' + (pl.tip == null ? 'Možnosť ' + (PLACEMENTS.indexOf(pl) + 1) : 'TYP ' + pl.tip) + '</b><br>' + pl.label + '</span>';
          host.textContent = '';
          PLACEMENTS.forEach((pl) => {
            const walls = pl.walls || [];
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'sp-tile';
            b.dataset.spPlace = pl.id;
            b.setAttribute('aria-pressed', String(pl.id === state.placement));
            const ready = drawn[sig(pl)];
            if (ready) { b.innerHTML = '<svg viewBox="0 0 110 76" aria-hidden="true">' + ready + '</svg>' + label(pl); host.appendChild(b); return; }
            const svg = [];
            walls.forEach((side) => svg.push(wallPoly(wallFace(side), side === 'left' || side === 'right')));
            svg.push('<polygon points="' + pts([ISO(0,0,0), ISO(1,0,0), ISO(1,1,0), ISO(0,1,0)]) + '" fill="rgba(18,18,18,.05)"/>');
            if (!pl.noPosts) {
              (pl.freePosts ? [[0,0],[1,1]] : [[0,0],[1,0],[1,1],[0,1]]).forEach((c) => {
                if (walls.indexOf('rear') > -1 && c[1] === 0) return;
                if (walls.indexOf('front') > -1 && c[1] === 1) return;
                if (walls.indexOf('left') > -1 && c[0] === 0) return;
                if (walls.indexOf('right') > -1 && c[0] === 1) return;
                /* Previs: na dlaždici tvaru musí ten rad stĺpov chýbať rovnako
                   ako na modeli, inak si zákazník vyberá niečo iné, než vidí. */
                if (pl.cantilever === 'left' && c[0] === 0) return;
                if (pl.cantilever === 'right' && c[0] === 1) return;
                const q0 = ISO(c[0], c[1], 0), q1 = ISO(c[0], c[1], ROOF);
                svg.push('<line x1="' + q0[0] + '" y1="' + q0[1] + '" x2="' + q1[0] + '" y2="' + q1[1] + '" class="sp-tile__ink" stroke-width="2.6"/>');
              });
            }
            svg.push('<polygon points="' + pts([ISO(0,0,ROOF), ISO(1,0,ROOF), ISO(1,1,ROOF), ISO(0,1,ROOF)]) + '" fill="#fff" class="sp-tile__ink" stroke-width="2"/>');
            for (let i = 1; i < 8; i++) {
              const t = i / 8, q0 = ISO(t, 0, ROOF), q1 = ISO(t, 1, ROOF);
              svg.push('<line x1="' + q0[0] + '" y1="' + q0[1] + '" x2="' + q1[0] + '" y2="' + q1[1] + '" class="sp-tile__ink" stroke-width="1.1"/>');
            }
            b.innerHTML = '<svg viewBox="0 0 110 76" aria-hidden="true">' + svg.join('') + '</svg>' + label(pl);
            host.appendChild(b);
          });
        };

        /* Celý vzorkovník RAL Classic: štyri číslice kódu a šesť znakov farby.
           Odtieň na obrazovke je orientačný, záväzné je číslo. */
        const RAL_VSETKY = '1000CDBA881001D0B0841002D2AA6D1003F9A8001004E49E001005CB8E001006E290001007E88C001011AF804F1012DDAF271013E3D9C61014DDC49A1015E6D2B51016F1DD381017F6A9501018FACA301019A48F7A1020A08F651021F6B6001023F7B5001024BA8F4C1026FFFF001027A77F0E1028FF9B001032E2A3001033F99A1C1034EB9C521035908370103680643F1037F092002000DD79072001BE4E202002C639272003FA842B2004E75B122005FF23002007FFA4212008F3752C2009E155012010D4652F2011EC7C252012DB6A5020139545272017FA44023000AB25243001A021283002A1232B30038D1D2C3004701F2930055E20283007402225300970373130117E292C3012CB8D7330139C322E3014D474793015E1A6AD3016AC40343017D3545F3018D141523020C1121C3022D56D563024F700003026FF00003027B420413028E725123031AC323B30327115213033B24C4340018A5A834002933D504003D15B8F4004691639400583639D400699257240074A203B40089046844009A389954010C6367840118773A140126B68805000384C7050011F476450022B2C7C50032A375650041D1F2A5005154889500741678D5008313C4850092E5978501013447C5011232C3F50123481B85013232D5350146C7C9850152874B250170E518D501821888F50191A578450200B4151502107737A50222F2A5A50234D668E50246A93B050252964785026102C546000327662600128713E600227623560034B573E60040E424360050F4336600640433B6007283424600835382E600926392F60103E753B601168825B601231403D6013797C5A601444433760153D403A6016026A526017468641601848A43F6019B7D9B16020354733602186A47C60223E3C326024008754602553753C6026005D52602781C0BB60282D5546602900724360320F85586033478A8460347FB0B260351B542C6036005D4C603725E712603800F70070007E8B9270018F999F7002817F6870037A7B6D70049EA0A170056B716F7006756F61700874664370095B62597010575D577011555D6170125961637013555548701551565C7016373F4370212E323470224B4D4670238184797024474A507026374447703093938870315D69707032B9B9A8703381897970349391767035CBD0CC70369A969770377C7F7E7038B4B8B070396B695F70409DA3A670428F969570434E54517044BDBDB2704591969A704682898E7047CFD0CF7048888175800088714280019C6B3080027B5141800380542F80048F4E3580076F4A2F80086F4F2880115A3A298012673831801449392D8015633A3480164C2F26801744322D80193F3A3A8022211F208023A65E2F802479553C8025755C4980284E3B2B8029773C279001EFEBDC9002DDDED49003F4F8F490042E303290050A0A0D9006A5A8A690078F8F8C9010F7F9EF9011292C2F9012FFFDE69016F7FBF590172A2D2F9018CFD3CD90229C9C9C90237E8182'
          .match(/.{10}/g).map((r) => ({ ral: 'RAL ' + r.slice(0, 4), name: 'Vlastný odtieň', hex: '#' + r.slice(4).toLowerCase(), std: false }));
        /* Farba podľa kódu: najprv z palety výrobku (tá vie názov aj či je
           v cene), potom z celého vzorkovníka. */
        const najdiFarbu = (ral) => (typeof ral === 'string'
          && (BIO.colors.find((c) => c.ral === ral) || RAL_VSETKY.find((c) => c.ral === ral))) || null;

        const chipFarby = (c, current) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'sp-colorchip';
          b.setAttribute('aria-pressed', String(c.ral === current.ral));
          b.setAttribute('title', `${c.name} ${c.ral}`);
          b.innerHTML = `<span style="--sp-swatch:${c.hex}"></span><small>${c.ral.replace('RAL ', '').replace('DB ', 'DB')}</small>`;
          return b;
        };
        /* Ľubovoľná farba RAL: zákazník napíše číslo odtieňa. Pri Soltecu je
           k tomu jeden rad bežných striedmych odtieňov; výrazné farby sa
           neukazujú (rozhodnutie majiteľa), napísať sa dajú všetky. */
        const RAL_NAVRHY = ['9005', '7021', '7024', '7039', '7035', '9010', '8014', '8019'];
        const buildInaFarba = (host, current, kam) => {
          let box = host.querySelector(':scope > details');
          const cena = BIO.surcharge && BIO.surcharge[kam];
          if (!box) {
            box = document.createElement('details');
            box.className = 'sp-inefarby';
            box.open = !current.std;
            box.innerHTML = `<summary><span>Ľubovoľná farba RAL</span> <b>+ ${money.format(cena)} €</b></summary>`
              + '<div class="sp-ral"><label class="sp-ral__pole"><span>Číslo RAL</span><input type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="napr. 7024"></label>'
              + '<i class="sp-ral__vzorka" aria-hidden="true"></i><span class="sp-ral__stav" role="status"></span></div>'
              + `<button type="button" hidden data-sp-ine-kam="${kam}"></button>`
              + '<div class="sp-colorrow kvx-colors" role="group" aria-label="Bežné odtiene RAL"></div>'
              + '<p class="sp-side-note">Napíšte číslo odtieňa RAL. Farba na obrazovke je orientačná.</p>';
            const pole = box.querySelector('input');
            const pouzi = box.querySelector(':scope > button');
            pole.addEventListener('input', (e) => {
              e.stopPropagation();
              pole.value = pole.value.replace(/\D/g, '').slice(0, 4);
              const stav = box.querySelector('.sp-ral__stav');
              stav.textContent = '';
              if (pole.value.length < 4) return;
              const c = najdiFarbu('RAL ' + pole.value);
              if (!c) { stav.textContent = 'Taký odtieň nie je'; return; }
              if (c.std) {
                host.querySelector(`:scope > .sp-colorchip[title$="${c.ral}"]`).click();
                stav.textContent = 'Je v cene';
                return;
              }
              pouzi.dataset.spIneRal = c.ral;
              pouzi.click();
            });
            host.appendChild(box);
          }
          /* Skryté tlačidlo nesie zvolený odtieň, aby ho súhrn aj zápis do
             adresy čítali rovnako ako každú inú vybranú vzorku. */
          const pouzi = box.querySelector(':scope > button');
          pouzi.setAttribute('aria-pressed', String(!current.std));
          pouzi.title = current.std ? '' : `${current.name} ${current.ral}`;
          const rad = box.querySelector('.sp-colorrow');
          if (rad) {
            rad.textContent = '';
            RAL_NAVRHY.map((k) => najdiFarbu('RAL ' + k)).forEach((c) => {
              const b = chipFarby(c, current);
              b.dataset.spIneRal = c.ral;
              b.dataset.spIneKam = kam;
              rad.appendChild(b);
            });
          }
          const pole = box.querySelector('input');
          if (document.activeElement !== pole) { pole.value = current.std ? '' : current.ral.slice(4); box.querySelector('.sp-ral__stav').textContent = ''; }
          const vzorka = box.querySelector('.sp-ral__vzorka');
          vzorka.hidden = current.std === true;
          vzorka.style.background = current.std ? '' : current.hex;
        };

        const buildColors = (host, current, attr) => {
          if (!host) return;
          host.querySelectorAll(':scope > .sp-colorchip').forEach((b) => b.remove());
          /* V rade sú farby v cene. Pri Soltecu je to jeho základná paleta
             v poradí z cenníka. Index ostáva poradím v dátach, aby platili
             staršie odkazy s farbou. */
          const box = host.querySelector(':scope > details');
          BIO.colors.filter((c) => c.std).sort((a, b) => (a.rad || 0) - (b.rad || 0)).forEach((c) => {
            const b = chipFarby(c, current);
            b.dataset[attr] = String(BIO.colors.indexOf(c));
            host.insertBefore(b, box);
          });
          /* Ľubovoľný odtieň sa ponúka len tam, kde má príplatok v cenníku
             (Soltec). Koverta má svojich štrnásť farieb. */
          if (BIO.surcharge && BIO.surcharge[attr === 'spLouverColor' ? 'louver' : 'frame']) buildInaFarba(host, current, attr === 'spLouverColor' ? 'louver' : 'frame');
        };
        const buildRoofFinishes = () => {
          let wrap = cfgRoot.querySelector('[data-sp-roof-colors-wrap]');
          let host = cfgRoot.querySelector('[data-sp-roof-colors]');
          /* Add the selector to older standalone markup. The options remain
             hidden for louvered or glazed roofs, exactly like in Shopify. */
          if (!wrap || !host) {
            const frameColors = cfgRoot.querySelector('[data-sp-frame-colors]');
            if (frameColors) {
              wrap = document.createElement('div');
              wrap.className = 'sp-roof-finish';
              wrap.dataset.spRoofColorsWrap = '';
              wrap.hidden = true;
              wrap.innerHTML = '<div class="sp-step__label"><b>Strešný ISO panel</b><span class="sp-step__val" data-sp-roof-val></span></div>'
                + '<p class="sp-roof-finish__legend"><span>vrch</span><span>spodná strana</span></p>'
                + '<div class="sp-roofcolors" role="group" aria-label="Kombinácia farby vrchnej a spodnej strany strešného panela" data-sp-roof-colors></div>'
                + '<p class="sp-side-note">Všetkých päť kombinácií je v cene.</p>';
              const paletteNote = frameColors.nextElementSibling;
              if (paletteNote) paletteNote.before(wrap); else frameColors.after(wrap);
              host = wrap.querySelector('[data-sp-roof-colors]');
            }
          }
          if (!wrap || !host) return;
          /* Koverta kryje strechu trapézovým plechom vo farbe konštrukcie, nie
             sendvičovým ISO panelom — voľba vrchu a spodku panela sem nepatrí
             a ponúkala odtiene, ktoré Koverta nerobí. */
          const available = model().roof === 'panel' && model().glazed !== true
            && model().roofKit !== 'koverta';
          wrap.hidden = !available;
          if (!available) { host.textContent = ''; return; }
          const chosen = ROOF_FINISHES[state.roofFinish] || ROOF_FINISHES[0];
          const value = wrap.querySelector('[data-sp-roof-val]');
          if (value) value.textContent = `${chosen.top} / ${chosen.bottom}`;
          host.textContent = '';
          ROOF_FINISHES.forEach((finish, i) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'sp-roofchip';
            button.dataset.spRoofFinish = String(i);
            button.setAttribute('aria-pressed', String(i === state.roofFinish));
            button.setAttribute('aria-label', `Strešný panel: vrch ${finish.top}, spodná strana ${finish.bottom}`);
            button.innerHTML = `<span class="sp-roofchip__sample" aria-hidden="true"><i style="--sp-roof-top:${finish.topHex}"></i><i style="--sp-roof-bottom:${finish.bottomHex}"></i></span>`
              + `<span><strong>${finish.top.replace('RAL ', '')}</strong><small>spodok ${finish.bottom.replace('RAL ', '')}</small></span>`;
            host.appendChild(button);
          });
        };

        /* Posun rozmeru po jednej katalógovej zastávke.
           Posuvník sa na telefóne trafí ťažko: na 304 px širokom páse je jeden
           pixel pätnásť milimetrov a zastávok je osemnásť, takže sa prstom
           preskakuje cez dve naraz a späť. Vedľa neho preto stoja dve tlačidlá,
           ktoré posunú presne o jednu zastávku. Kto chce konkrétne číslo,
           napíše ho do políčka pri výpise — to už na stránke je. */
        const nudge = (kind, dir) => {
          const m = model();
          if (kind === 'h') {
            const el = q('[data-sp-h]');
            if (!el) return;
            const krok = 100;
            const lo = Number(el.min) || 2000, hi = Number(el.max) || 2800;
            state.height = Math.max(lo, Math.min(hi,
              Math.round((state.height + dir * krok) / krok) * krok));
          } else {
            const list = kind === 'w' ? m.widths : m.lengths;
            if (!list || !list.length) return;
            const now = kind === 'w' ? widthMM() : lengthMM();
            /* Prvá zastávka, ktorá nie je pred nami. Keď na nej práve stojíme,
               ide sa o jednu ďalej — inak by tlačidlo nerobilo nič. */
            let i = list.findIndex((v) => v >= now - 0.5);
            if (i < 0) i = list.length - 1;
            if (dir > 0) i = Math.min(list.length - 1, list[i] > now + 0.5 ? i : i + 1);
            else i = Math.max(0, list[i] < now - 0.5 ? i : i - 1);
            const val = list[i];
            if (state.naMieru) state.naMieru[kind === 'w' ? 'w' : 'l'] = null;
            if (kind === 'w') { state.widthValue = val; state.width = dimensionBandIndex(list, val); }
            else { state.lengthValue = val; state.length = dimensionBandIndex(list, val); }
            oznacRozmer(true, kind);
          }
          clampToModel();
          scheduleRender();
        };
        const KROKY = { w: ['Šírka', 'šírku'], l: ['Dĺžka', 'dĺžku'], h: ['Výška', 'výšku'] };
        const buildNudgers = () => {
          ['w', 'l', 'h'].forEach((kind) => {
            const slider = cfgRoot.querySelector(`[data-sp-${kind}]`);
            if (!slider || slider.dataset.spNudge === '1') return;
            const host = slider.parentNode;
            if (!host) return;
            slider.dataset.spNudge = '1';
            const rad = document.createElement('div');
            rad.className = 'sp-nudge';
            const btn = (dir, znak, popis) => {
              const b = document.createElement('button');
              b.type = 'button';
              b.className = 'sp-nudge__btn';
              b.dataset.spNudge = kind;
              b.dataset.spNudgeDir = String(dir);
              b.setAttribute('aria-label', `${popis} ${KROKY[kind][1]} o jeden katalógový rozmer`);
              b.textContent = znak;
              return b;
            };
            host.insertBefore(rad, slider);
            rad.appendChild(btn(-1, '−', 'Zmenšiť'));
            rad.appendChild(slider);
            rad.appendChild(btn(1, '+', 'Zväčšiť'));
          });
        };

        /* Krytina strechy G. Cenník jej cenu neuvádza, tak voľba mení model
           a text dopytu, nie sumu — a povie to rovno, aby zákazník nečakal,
           že je krytina v cene. */
        const buildKvStrecha = () => {
          let wrap = cfgRoot.querySelector('[data-sp-kv-strecha-wrap]');
          if (!kvPanelVolba()) { if (wrap) wrap.hidden = true; return; }
          if (!wrap) {
            const after = cfgRoot.querySelector('[data-sp-frame-colors]');
            if (!after) return;
            wrap = document.createElement('div');
            wrap.className = 'sp-roof-finish';
            wrap.dataset.spKvStrechaWrap = '';
            wrap.innerHTML = '<div class="sp-step__label"><b>Strecha</b><span class="sp-step__val" data-sp-kv-strecha-val></span></div>'
              + '<div class="sp-roofcolors" role="group" aria-label="Strecha" data-sp-kv-strechy></div>'
              + '<p class="sp-side-note">Sendvičový panel: jadro 3 cm a vlna 4 cm, spolu 7 cm. Zdola rovný podhľad, pod strechou tichšie a menej teplo.</p>';
            after.after(wrap);
          }
          wrap.hidden = false;
          const moznosti = [
            { id: 'trapez', label: 'Trapézový plech', about: 'vlna, zdola plech', top: '#9aa3a8', low: '#cfd6dc' },
            { id: 'panel', label: 'Sendvičový panel', about: '70 mm, zdola rovný', top: '#9aa3a8', low: '#e6e4de' }
          ];
          const val = wrap.querySelector('[data-sp-kv-strecha-val]');
          if (val) val.textContent = (moznosti.find((o) => o.id === state.kvStrecha) || moznosti[0]).label;
          const host = wrap.querySelector('[data-sp-kv-strechy]');
          host.textContent = '';
          moznosti.forEach((o) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'sp-roofchip';
            b.dataset.spKvStrecha = o.id;
            b.setAttribute('aria-pressed', String(state.kvStrecha === o.id));
            b.innerHTML = `<span class="sp-roofchip__sample" aria-hidden="true"><i style="--sp-roof-top:${o.top}"></i><i style="--sp-roof-bottom:${o.low}"></i></span>`
              + `<span><strong>${o.label}</strong><small>${o.about}</small></span>`;
            host.appendChild(b);
          });
        };

        const buildRoofSkins = () => {
          let wrap = cfgRoot.querySelector('[data-sp-roof-skin-wrap]');
          let host = cfgRoot.querySelector('[data-sp-roof-skins]');
          if (!wrap || !host) {
            const after = cfgRoot.querySelector('[data-sp-roof-colors-wrap]')
              || cfgRoot.querySelector('[data-sp-frame-colors]');
            if (!after) return;
            wrap = document.createElement('div');
            wrap.className = 'sp-roof-finish';
            wrap.dataset.spRoofSkinWrap = '';
            wrap.hidden = true;
            wrap.innerHTML = '<div class="sp-step__label"><b>Krytina strechy</b><span class="sp-step__val" data-sp-roof-skin-val></span></div>'
              + '<div class="sp-roofcolors" role="group" aria-label="Krytina strechy" data-sp-roof-skins></div>'
              + '<p class="sp-side-note" data-sp-roof-skin-note></p>';
            /* Krytina pred farbou panela: najprv sa volí, čím je strecha
               krytá, potom jej odtieň — inak ostala voľba krytiny pod
               okrajom panela a dala sa prehliadnuť (pokyn majiteľa, 17. 12. 2026). */
            const panelWrap = cfgRoot.querySelector('[data-sp-roof-colors-wrap]');
            if (panelWrap) panelWrap.before(wrap); else after.after(wrap);
            host = wrap.querySelector('[data-sp-roof-skins]');
          }
          if (!wrap || !host) return;
          /* Panelová strecha má krytinu vždy — buď na výber (G), alebo danú
             (F s ISO panelom). Lamelová a trapézová strecha krytinu nevolí. */
          const volitelna = model().glazed === true;
          const available = model().roof === 'panel' && model().roofKit !== 'koverta';
          wrap.hidden = !available;
          if (!available) { host.textContent = ''; return; }
          /* Všetky krytiny na jednom mieste (pokyn majiteľa, 17. 12. 2026):
             ISO panel nesie rada F, sklo a zelenú strechu rada G. Kým sa
             ukazovala len krytina zvoleného modelu, videl zákazník pri F
             jedinú možnosť a o skle sa nedozvedel. Voľba inej krytiny prepne
             model na zodpovedajúci z druhej rady (F170 ↔ G170). */
          const parF = volitelna ? parKrytiny(false) : state.model;
          const parG = volitelna ? state.model : parKrytiny(true);
          /* Jediná možnosť (autoprístrešok má len ISO panel) nie je voľba:
             sekcia s jedným zamknutým tlačidlom len odsúvala ďalšie voľby pod
             okraj. ISO panel pomenúva hneď nasledujúca sekcia „Strešný ISO
             panel“ (pokyn majiteľa, 17. 12. 2026). */
          if (!parG) { wrap.hidden = true; host.textContent = ''; return; }
          const chosen = roofSkin();
          const value = wrap.querySelector('[data-sp-roof-skin-val]');
          if (value) value.textContent = chosen ? chosen.label : ROOF_FIXED.label;
          const note = wrap.querySelector('[data-sp-roof-skin-note]');
          if (note) {
            note.textContent = chosen
              ? `${chosen.about} Nosný profil ${chosen.sec}, stupne zaťaženia`
                + ` ${chosen.caps}. Krytinu cenník neuvádza sumou, Soltec ju oceňuje`
                + ' individuálne pre každý projekt, preto nie je v cene vyššie.'
              : `${ROOF_FIXED.about} Vrch a spodok panela vyberiete nižšie.`;
          }
          if (note && (!krytinaDosiahne(parF) || !krytinaDosiahne(parG))) {
            note.textContent += ' Pre nedostupnú krytinu najprv upravte pôdorys v kroku Rozmer.';
          }
          host.textContent = '';
          const chip = (attr, pressed, label, sec, top, low, enabled) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'sp-roofchip';
            button.dataset.spRoofSkin = attr;
            button.disabled = !enabled;
            button.setAttribute('aria-pressed', String(pressed));
            button.setAttribute('aria-label', `Krytina strechy: ${label}${enabled ? '' : ' (nedostupná pre zvolený rozmer)'}`);
            button.innerHTML = `<span class="sp-roofchip__sample" aria-hidden="true"><i style="--sp-roof-top:${top}"></i><i style="--sp-roof-bottom:${low}"></i></span>`
              + `<span><strong>${label}</strong><small>${sec}</small></span>`;
            host.appendChild(button);
          };
          if (parF) chip('iso', !volitelna, ROOF_FIXED.label, ROOF_FIXED.sec, '#d7d5c8', '#a7aaa8', krytinaDosiahne(parF));
          if (parG) {
            ROOF_SKINS.forEach((sk, i) => chip(String(i), volitelna && i === state.roofSkin,
              sk.label, `profil ${sk.sec}`, sk.chipTop, sk.chipLow, krytinaDosiahne(parG)));
          }
        };

        /* The movement control belongs to the side currently being edited.
           It used to be rebuilt inside priceLines() for all four sides, so the
           last side in that loop silently won. Keeping the renderer here also
           makes the price calculation pure and movement independent of totals. */
        const renderSideMover = () => {
          const host = cfgRoot.querySelector('[data-sp-side-move]');
          if (!host) return;
          const side = state.activeSide;
          const movable = SIDE_MOVES[state.sides[side]];
          const where = SIDE_LOCATIVE[side];
          host.hidden = !movable;
          if (!movable) { host.textContent = ''; return; }
          host.innerHTML = `<div class="sp-side-move__head"><b>Pohyb: ${SIDE_LABEL[side].toLowerCase()} strana</b><span>potiahnite alebo podržte</span></div>`
            + `<div class="sp-louver-run">`
            + `<button type="button" class="sp-louver-btn" data-sp-louver-hold="-1" data-sp-hold-ch="side" aria-label="Zatvárať ${movable} na ${where} strane, podržte"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9l-6 6-6-6"/></svg></button>`
            + `<input class="sp-louver-range" type="range" min="0" max="100" step="1" data-sp-side-range aria-label="Odsunutie ${where} strany, 0 zatvorené až 100 odsunuté">`
            + `<button type="button" class="sp-louver-btn" data-sp-louver-hold="1" data-sp-hold-ch="side" aria-label="Odsúvať ${movable} na ${where} strane, podržte"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>`
            + `</div><span class="sp-louver-pct" data-sp-side-pct aria-live="polite"></span>`;
          syncSideMove();
        };
        const buildLoads = () => {
          const host = cfgRoot.querySelector('[data-sp-loads]');
          if (!host) return;
          if (!hasLoads()) { host.textContent = ''; return; }   // don't leave the last model's chips behind
          const hint = { 60: 'nížiny', 100: 'nížiny', 120: 'podhorie', 160: 'podhorie', 240: 'hory' };
          host.textContent = '';
          loadList().forEach((load, index) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'sp-chip';
            b.dataset.spLoadIdx = String(index);
            b.setAttribute('aria-pressed', String(index === state.load));
            b.innerHTML = '<strong>' + load + ' kg/m²</strong><span>' + (hint[load] || '') + '</span>';
            host.appendChild(b);
          });
        };

        const buildSideOpts = () => {
          /* Pôdorys v kroku „Vyberte stranu" mal pevný pomer 3 : 2, takže
             prístrešok 2,5 × 5,2 m sa kreslil ako široký obdĺžnik a strany
             dlhé 5 200 mm boli tie krátke. Pomer teraz sedí s rozmerom a v
             ploche stojí, o aký rozmer ide. Vodorovná os pôdorysu je hĺbka —
             ohraničujú ju tlačidlá Zadná a Predná, ktoré merajú šírku; Ľavá a
             Pravá sú zvislé hrany dlhé cez hĺbku. */
          const plan = cfgRoot.querySelector('.sp-sides__plan');
          if (plan) {
            /* Pomer sa orezáva: pri 2,5 × 6 m by bol pôdorys dvaapolkrát vyšší
               než širší a zabral by celý krok. Orientáciu ukáže aj zmiernený
               pomer, presné rozmery stoja v ploche. */
            const pomer = Math.min(1.35, Math.max(0.74, widthMM() / lengthMM()));
            plan.style.aspectRatio = String(pomer);
            plan.textContent = `${mm(widthMM())} × ${mm(lengthMM())}`;
          }
          const host = q('[data-sp-side-opts]');
          /* Pri Koverte pre 3 autá sa strana nevyberá (steny sú na
             požiadanie), tak krok nemá vyzývať „Vyberte stranu“. */
          const nadpis = host.closest('[data-sp-stepno]');
          const nadpisB = nadpis && nadpis.querySelector('.sp-step__label b');
          const nadpisText = nadpisB && [...nadpisB.childNodes].reverse().find((n) => n.nodeType === 3 && n.textContent.trim());
          if (nadpisText) {
            if (!nadpisB.dataset.povodny) nadpisB.dataset.povodny = nadpisText.textContent;
            nadpisText.textContent = kvTriAuta() ? ' Steny' : nadpisB.dataset.povodny;
          }
          if (!kvStenaSmie(state.activeSide)) state.activeSide = prvaVolnaStrana();
          const side = state.activeSide;
          host.textContent = '';
          if (kvTriAuta()) {
            cfgRoot.querySelectorAll('[data-sp-side]').forEach((btn) => { btn.hidden = true; });
            const p = document.createElement('p');
            /* Vlastná trieda: nadpisy skupín (`__group`) skin Koverty skrýva,
               a s nimi aj túto vetu — krok Boky ostal pri 9 m prázdny. */
            p.className = 'sp-side-opts__info';
            p.textContent = 'Steny k prístrešku pre 3 autá robíme len na požiadanie. Napíšte nám ich do poznámky v dopyte a nacenime ich v ponuke.';
            host.appendChild(p);
            const noteEl = q('[data-sp-side-note]');
            if (noteEl) noteEl.textContent = '';
            renderSideMover();
            return;
          }
          let lastGroup = '';
          /* Model si smie zoznam výplní zúžiť. Cenník ich neviaže na model —
             kapitola o doplnkoch hovorí všeobecne o „stranách prístreška
             alebo pergoly" — ale poznámky pri modeloch F vymenúvajú sklenené,
             ALU a drevené panely a ZIP roletu, kým pri SL nič také nestojí.
             Kým to výrobca nepotvrdí, neuberá sa nič; keď potvrdí, je to jedno
             pole v dátach modelu a nie zásah do kódu. */
          const povolene = Array.isArray(model().sideIds) ? model().sideIds : null;
          /* Koverta: zo všetkých štyroch strán sa uzavrieť nedá — keď už
             stoja tri steny, štvrtá strana ponúka len „Otvorená“. */
          const plno = state.sides[side] === 'open' && kvSteny().length >= kvMaxStien();
          /* Stranu, ktorú celú zaberá zadný box, už nie je čím uzavrieť. */
          const podBoxom = Boolean(boxNaStrane(side)) && sideSpan(side) < 200;
          SIDE_OPTS.filter((o) => o.id === 'open' || !povolene || povolene.indexOf(o.id) > -1)
            .forEach((o) => {
            const group = o.id === 'open' ? 'Bez výplne'
              : o.coskoro ? 'Čoskoro'
              : SIDE_MOVES[o.id] ? 'Pohyblivé tienenie a panely' : 'Pevné výplne';
            if (group !== lastGroup) {
              const heading = document.createElement('p');
              heading.className = 'sp-side-opts__group';
              heading.textContent = group;
              host.appendChild(heading);
              lastGroup = group;
            }
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'sp-sideopt' + (o.coskoro ? ' sp-sideopt--coskoro' : '');
            b.dataset.spSideOpt = o.id;
            b.setAttribute('aria-pressed', String(state.sides[side] === o.id));
            if (o.id !== 'open' && (plno || podBoxom)) b.disabled = true;
            b.innerHTML = `<span class="sp-sideopt__copy"><strong>${o.label}</strong><em>${o.note}</em></span>`
              + `<i class="sp-sideopt__check" aria-hidden="true"></i>`;
            host.appendChild(b);
          });
          cfgRoot.querySelectorAll('[data-sp-side]').forEach((btn) => {
            btn.hidden = !kvStenaSmie(btn.dataset.spSide);
            btn.setAttribute('aria-expanded', String(btn.dataset.spSide === side));
            btn.classList.toggle('is-set', state.sides[btn.dataset.spSide] !== 'open');
            /* Pre vrstvu vzhľadu: aká výplň na strane je (podpis pod tlačidlom). */
            const vyplnStrany = SIDE_OPTS.find((o) => o.id === state.sides[btn.dataset.spSide]);
            btn.dataset.spFill = state.sides[btn.dataset.spSide] || 'open';
            btn.dataset.spFillLabel = vyplnStrany ? vyplnStrany.label : 'Otvorená';
          });
          const span = sideSpan(side);
          let note = `${SIDE_LABEL[side]} strana meria ${mm(side === 'front' || side === 'rear' ? lengthMM() : widthMM())}.`;
          if (plno) note += ' Prístrešok sa nedá uzavrieť zo všetkých štyroch strán, jedna ostáva otvorená na vjazd.';
          if (sikmaStrana('front')) note += ' Predná a zadná strana sú pri modeli ' + (model().label || 'SL') + ' šikmé, výplň sa na ne nemontuje.';
          if (podBoxom) note = `${SIDE_LABEL[side]} stranu celú zaberá zadný box, výplň na ňu netreba.`;
          else if (boxNaStrane(side)) note += ` Časť pri boxe zakrýva jeho stena, výplň meria ${mm(span)}.`;
          if (state.sides[side] === 'zip' && span > zipMaxL(side)) {
            note += ' ZIP roleta K130 je na túto stranu príliš dlhá, preto je rozdelená na ' + Math.ceil(span / zipMaxL(side)) + ' polia.';
          }
          if (state.sides[side] === 'zip' && state.height > 3000) {
            note += ' ZIP roleta K130 zvláda výšku do 3 000 mm, pri vyššej ju nacenime individuálne.';
          }
          q('[data-sp-side-note]').textContent = note;
          renderSideMover();
        };
        const syncSliders = () => {
          const m = model();
          const w = q('[data-sp-w]'), l = q('[data-sp-l]'), h = q('[data-sp-h]');
          const wrap = cfgRoot.querySelector('[data-sp-width-slider]');
          const loadField = cfgRoot.querySelector('[data-sp-load-field]');
          if (wrap) wrap.hidden = isLoad();
          if (loadField) loadField.hidden = !hasLoads() || loadList().length < 2;
          if (!isLoad()) {
            w.min = String(m.widths[0]);
            w.max = String(m.widths[m.widths.length - 1]);
            w.step = '1';
            w.value = String(widthMM());
          }
          l.min = String(m.lengths[0]);
          l.max = String(m.lengths[m.lengths.length - 1]);
          l.step = '1';
          l.value = String(lengthMM());
          /* The height had the only slider whose end the model did not set, so
             it kept the markup's 3 000 while every carport and canopy model
             carries maxHeight 2800 - the configurator would draw, and price, a
             structure taller than the model is made in. */
          /* Prístrešok Koverta sa vyrába v jednej výške — Expivi pri ňom
             otázku na výšku vôbec nemá, stĺp je vo všetkých 66 exportoch
             2 398 mm. Posuvník by teda ponúkal voľbu, ktorá neexistuje a
             cenu nemení; namiesto neho stojí v kroku odmeraný údaj. */
          const fixH = Number(m.fixedHeight) || 0;
          const hBox = h.closest('.sp-field');
          if (fixH) {
            state.height = fixH;
            if (hBox) hBox.hidden = true;
          } else if (hBox) {
            hBox.hidden = false;
          }
          const hMax = Number(m.maxHeight) || Number(h.max) || 3000;
          /* Spodný koniec výšky si model tiež nesie: oceľový prístrešok
             Koverta sa nerobí nižší než 2 200 mm, hliníkový Soltec ide inde. */
          const hMin = Number(m.minHeight) || Number(h.min) || 2000;
          h.min = String(hMin);
          h.max = String(hMax);
          h.step = '1';
          if (state.height > hMax) state.height = hMax;
          if (state.height < hMin) state.height = hMin;
          h.value = String(state.height);
          [w, l, h].forEach((s) => {
            const min = Number(s.min || 0), max = Number(s.max) || 1;
            s.style.setProperty('--sp-fill', `${((Number(s.value) - min) / (max - min || 1)) * 100}%`);
          });
          q('[data-sp-w-out]').textContent = mm(widthMM());
          q('[data-sp-l-out]').textContent = mm(lengthMM());
          q('[data-sp-h-out]').textContent = mm(state.height);
          if (!isLoad()) {
            q('[data-sp-w-min]').textContent = mm(m.widths[0]);
            q('[data-sp-w-max]').textContent = mm(m.widths[m.widths.length - 1]);
          }
          q('[data-sp-l-min]').textContent = mm(m.lengths[0]);
          q('[data-sp-l-max]').textContent = mm(m.lengths[m.lengths.length - 1]);
          q('[data-sp-h-min]').textContent = mm(hMin);
          q('[data-sp-h-max]').textContent = mm(hMax);
        };
        // Render synchronously: a dropped animation frame used to leave sliders
        // looking broken, and the redraw is cheap.
        let renderPending = false;
        let renderTimer = 0;
        const scheduleRender = () => {
          if (renderPending) return;
          renderPending = true;
          const run = () => { if (!renderPending) return; renderPending = false; window.clearTimeout(renderTimer); renderAll(); };
          window.requestAnimationFrame(run);
          renderTimer = window.setTimeout(run, 60);
        };
        const addChips = (label, items, active, key) => {
          const row = [`<div class="sp-add__lab">${label}</div>`, '<div class="sp-add__row">'];
          items.forEach((it, i) => {
            row.push(`<button type="button" class="sp-chip" data-sp-add-opt="${key}" data-sp-add-i="${i}" aria-pressed="${String(i === active)}"${it.off ? ' disabled' : ''}><strong>${it.t}</strong>${it.s ? `<span>${it.s}</span>` : ''}</button>`);
          });
          row.push('</div>');
          return row.join('');
        };

        /* Rozmerové voľby (počet stĺpov) sa kreslia rovnakými čipmi ako
           doplnky, ale sedia v kroku s veľkosťou — menia cenník aj model. */
        const buildSizePicks = () => {
          const host = q('[data-sp-picks-size]');
          if (!host || !PICKS_ROZMER.length) return;
          host.innerHTML = PICKS_ROZMER.map((g) => {
            const ai = g.opts.findIndex((o) => o.id === state.picks[g.id]);
            return `<div class="sp-add is-plain"><div class="sp-add__head"><div class="sp-add__t">${g.title}<small>${g.note || ''}</small></div></div>`
              + `<div class="sp-add__body">`
              + addChips('Prevedenie', g.opts.map((o) => ({ t: o.t, s: o.s || '' })), ai < 0 ? 0 : ai, 'pick:' + g.id)
              + `</div></div>`;
          }).join('');
        };

        const buildAddons = () => {
          const host = q('[data-sp-addons]');
          if (!host) return;
          const add = BIO.addons || {};
          const html = [];
          let count = 0;

          /* Odznak hovorí, koľko doplnkov je vybratých. Skupina z cenníka sa
             zapne už tým, že sa rozbalí, takže počítanie zapnutých spravilo
             z prázdnej rozbalenej skupiny vybratý doplnok. Skupiny preto
             posielajú v `picked`, čo naozaj prispieva. */
          const row = (key, on, title, note, body, off, picked) => {
            /* `picked` smie prísť aj ako počet — skupina doplnkov hlásila
               jedna, aj keď z nej bolo vybraté troje, a odznak potom tvrdil
               „1 vybraté" nad tromi položkami v súhrne. */
            if (typeof picked === 'number') count += picked;
            else if (picked === undefined ? on : picked) count++;
            html.push(`<div class="sp-add${off ? ' is-off' : ''}"><div class="sp-add__head"><div class="sp-add__t">${title}<small>${note}</small></div>`
              /* Namiesto prepínača tlačidlo „Pridať“ / „Pridané“: pri doplnku
                 sa zákazník rozhoduje, či ho chce, nie čo „zapína“. Vstup ostáva
                 ten istý checkbox, takže logika aj testy sa nemenia. */
              + `<label class="sp-pridat"><input type="checkbox" name="doplnok-${key}" data-sp-add-on="${key}"${on ? ' checked' : ''}${off ? ' disabled' : ''}>`
              + `<span class="sp-pridat__btn"><i aria-hidden="true"></i><b class="sp-pridat__nie">Pridať</b><b class="sp-pridat__ano">Pridané</b></span></label></div>`
              + `<div class="sp-add__body"${on ? '' : ' hidden'}>${on ? body() : ''}</div></div>`);
          };

          // rear box: on screen whenever the model has one in the price list, so
          // both the sizes and the reason a size is out of reach stay visible
          const ws = boxWidths(), ds = boxDepths();
          if (boxTable() && ws.length && ds.length) {
            const bp = boxPrice();
            const fits = Boolean(bp);
            const minW = Math.min.apply(null, ws.map((o) => o.v));
            const minD = Math.min.apply(null, ds.map((o) => o.v));
            row('box', state.box.on && fits, 'Zadný box',
                fits
                ? `Uzamykateľný sklad na konci prístrešku. Od ${money.format(boxOdCena(ws, ds) || bp.v)} €.`
                : `Najmenší box z cenníka je ${mm(minW)} × ${mm(minD)}. Zväčšite rozmer v kroku 2.`,
              () => [
                addChips('Šírka boxu', ws.map((o) => ({ t: mm(o.v), s: o.ok ? '' : 'širší ako prístrešok', off: !o.ok })), bp.wi, 'boxw'),
                addChips('Hĺbka boxu', ds.map((o) => ({ t: mm(o.v), s: o.ok ? '' : (o.overBay ? 'nad pole P1–P5' : 'dlhší ako prístrešok'), off: !o.ok })), bp.di, 'boxd'),
                addChips('Výplň', boxFinishOptions().map((o) => ({ t: o.label })), Math.max(0, boxFinishOptions().findIndex((o) => o.key === state.box.fin)), 'boxf'),
                `<p class="sp-add__note">${state.box.fin === 'wood' ? 'Rám boxu' : 'Box'} má farbu konštrukcie: ${state.frameColor.name}.</p>`,
                `<p class="sp-add__note">Box stojí pod strechou na jednom konci, takže sa zmestí do ${mm(widthMM())} šírky prístrešku${boxBayMax() < Infinity ? `, a jeho hĺbku cenník obmedzuje na ${mm(boxBayMax())} (pole P1–P5)` : ` a ${mm(lengthMM())} dĺžky`}. Väčší box otvoríte zväčšením prístrešku v kroku 2.</p>`
              ].join(''), !fits);
          } else if (add.box) {
            // the model itself has no box in the price list - say which ones do
            const labels = Object.keys(add.box.modelFamily || {})
              .filter((k) => BIO.models[k]).map((k) => BIO.models[k].label);
            row('box', false, 'Zadný box',
              labels.length ? `Cenník uvádza box pri modeloch ${labels.join(' a ')}. Model prepnete v kroku 1.`
                            : 'Pri tomto modeli cenník box neuvádza.',
              () => '', true);
          }

          // decorative soffit, by the square metre
          if (ceilingOptions().length) {
            const co = ceilingOptions();
            const ci = co.findIndex((o) => o.key === state.ceiling);
            row('ceiling', state.ceiling !== 'none', 'Dekoratívny strop',
              `Lamelový podhľad pod celou strechou, ${area1.format(ceilingArea())} m².`,
              () => addChips('Vyhotovenie',
                co.map((o) => ({ t: o.label, s: `${money.format(Math.round(BIO.addons.ceiling[o.key] * ceilingArea()))} €` })),
                ci < 0 ? 0 : ci, 'ceil'));
          }

          // lighting: a table of types and lengths where there is one, otherwise
          // the flat per-metre price the pergola list uses
          if (add.led) {
            const types = [['warm', 'Teplá biela'], ['neutral', 'Neutrálna'], ['rgb', 'RGB']];
            const lens = ['500', '1000', '1500'];
            const ti = Math.max(0, types.findIndex((t) => t[0] === state.ledSet.type));
            const price = add.led[state.ledSet.type] && add.led[state.ledSet.type][lens[state.ledSet.len]];
            const inBlade = model().roof !== 'panel';
            const qty = Math.max(1, state.ledSet.qty || 1);
            row('led', state.ledSet.on, 'LED osvetlenie',
              (inBlade ? 'Pás zapustený priamo v lamele. ' : 'Pás zapustený v priečnom profile. ')
                + (price ? `${money.format(price)} € / ks.` : ''),
              () => [
                addChips('Farba svetla', types.map((t) => ({ t: t[1] })), ti, 'ledt'),
                addChips('Dĺžka pásu', lens.map((v) => ({ t: mm(Number(v)) })), state.ledSet.len, 'ledl'),
                `<div class="sp-add__lab">Počet pásov</div><div class="sp-stepper">`
                  + `<button type="button" data-sp-led="-1" aria-label="Menej pásov">−</button>`
                  + `<output data-sp-led-out>${qty}</output>`
                  + `<button type="button" data-sp-led="1" aria-label="Viac pásov">+</button></div>`
              ].join(''));
          }

          // roof profiles, glass and sheet, by the metre or the square metre
          if (BIO.roofOpt) {
            const chosen = BIO.roofOpt.filter((it) => state.extras[it.id]);
            const total = chosen.reduce((a, it) => a + it.price * state.extras[it.id], 0);
            row('x-roof', !!state.extrasOpen.roof || chosen.length > 0, 'Strešné profily a výplne',
              chosen.length ? `${chosen.length} z ${BIO.roofOpt.length} · ${money.format(total)} €`
                            : `${BIO.roofOpt.length} možností z cenníka`,
              () => '<div class="sp-xlist">' + BIO.roofOpt.map((it) => {
                const q = state.extras[it.id] || 0;
                return `<div class="sp-xrow${q ? ' is-on' : ''}"><div class="sp-xrow__t"><b>${it.label}</b>`
                  + `<small>${money.format(it.price)} € / ${it.unit === 'm2' ? 'm²' : 'm'}</small></div>`
                  + `<div class="sp-stepper sp-stepper--sm">`
                  + `<button type="button" data-sp-x="${it.id}" data-sp-xd="-1" aria-label="Menej: ${it.label}">−</button>`
                  + `<output>${q}</output>`
                  + `<button type="button" data-sp-x="${it.id}" data-sp-xd="1" aria-label="Viac: ${it.label}">+</button>`
                  + '</div></div>';
              }).join('') + '</div>', false, chosen.length > 0);
          }

          // everything else the catalogue prices, straight from the payload
          (BIO.extras || []).forEach((g) => {
            const chosen = g.items.filter((it) => state.extras[it.id]);
            /* An item the catalogues do not price carries null, and the summary
               already calls that "na nacenenie". Multiplying it out gave 0, so
               the list offered the Solar Pack at 0 € and the group total quietly
               left it out - two places saying different things about one item. */
            const priced = chosen.filter((it) => it.price != null);
            const total = priced.reduce((a, it) => a + it.price * state.extras[it.id], 0);
            const toAsk = chosen.length - priced.length;
            const sum = toAsk
              ? (priced.length ? `${money.format(total)} € + ${toAsk} na nacenenie` : 'na nacenenie')
              : `${money.format(total)} €`;
            const anyPriced = g.items.some((it) => it.price != null);
            row('x-' + g.id, !!state.extrasOpen[g.id] || chosen.length > 0, g.label,
              chosen.length ? `${chosen.length} ${chosen.length === 1 ? 'položka' : chosen.length < 5 ? 'položky' : 'položiek'} · ${sum}`
                            : `${g.items.length} ${g.items.length < 5 ? 'možnosti' : 'možností'}${anyPriced ? ' z cenníka' : ' na nacenenie'}`,
              () => '<div class="sp-xlist">' + g.items.map((it) => {
                const q = state.extras[it.id] || 0;
                return `<div class="sp-xrow${q ? ' is-on' : ''}">`
                  + `<div class="sp-xrow__t"><b>${it.label}</b><small>${it.price == null ? 'na nacenenie' : `${money.format(it.price)} € / ks`}</small></div>`
                  + `<div class="sp-stepper sp-stepper--sm">`
                  + `<button type="button" data-sp-x="${it.id}" data-sp-xd="-1" aria-label="Menej: ${it.label}">−</button>`
                  + `<output>${q}</output>`
                  + `<button type="button" data-sp-x="${it.id}" data-sp-xd="1" aria-label="Viac: ${it.label}">+</button>`
                  + '</div></div>';
              }).join('') + '</div>', false,
              /* Soltec ostáva na pôvodnom počítaní po skupinách. */
              BIO.singleModel ? chosen.reduce((a, it) => a + (state.extras[it.id] || 0), 0) : chosen.length > 0);
          });

          // anchoring
          if (BIO.anchors) {
            const opts = [['galv', 'Galvanizované'], ['coated', 'Galv. + náter'], ['inox', 'Nerez']];
            const ai = opts.findIndex((o) => o[0] === state.anchor);
            row('anchor', state.anchor !== 'none', 'Vonkajšie kotvenie',
              'Odporúčame pri vetre nad 80 km/h.',
              () => addChips('Prevedenie', opts.map((o) => ({ t: o[1], s: money.format(BIO.anchors[o[0]]) + ' € / ks' })), ai < 0 ? 0 : ai, 'anch'));
          }

          // sensors
          if (add.sensors) {
            const priced = (BIO.addons && BIO.addons.sensors) || {};
            const list = Object.keys({ wind: 'Snímač vetra', rain: 'Snímač dažďa', temp: 'Snímač teploty', snow: 'Snímač snehu', presence: 'Snímač prítomnosti' })
              .filter((k) => priced[k] != null)
              .map((k) => [k, { wind: 'Snímač vetra', rain: 'Snímač dažďa', temp: 'Snímač teploty', snow: 'Snímač snehu', presence: 'Snímač prítomnosti' }[k]]);
            const anyOn = list.some((s) => state.sensors[s[0]]);
            row('sensors', anyOn, 'Senzory',
              'Automatické zatvorenie podľa počasia.',
              () => `<div class="sp-add__row">` + list.map((s) =>
                `<button type="button" class="sp-chip" data-sp-add-sensor="${s[0]}" aria-pressed="${String(!!state.sensors[s[0]])}"><strong>${s[1]}</strong><span>${money.format(add.sensors[s[0]])} €</span></button>`
              ).join('') + '</div>');
          }

          /* Prevedenia. Prístrešok má jeden tvar, mení sa na ňom rozmer,
             farba, steny — a tieto voľby. Sú to prepínače, nie vypínače,
             takže tu nesedia v rozbaľovacej karte, ale ako riadok čipov. */
          PICKS_DOPLNKY.forEach((g) => {
            const ai = g.opts.findIndex((o) => o.id === state.picks[g.id]);
            if (state.picks[g.id] !== (g.opts[0] && g.opts[0].id)) count++;
            html.push(`<div class="sp-add is-plain"><div class="sp-add__head"><div class="sp-add__t">${g.title}<small>${g.note || ''}</small></div></div>`
              + `<div class="sp-add__body">`
              + addChips('Prevedenie', g.opts.map((o) => ({ t: o.t, s: o.s || (Number.isFinite(o.cena) ? money.format(o.cena) + ' €' : '') })),
                         ai < 0 ? 0 : ai, 'pick:' + g.id)
              + `</div></div>`);
          });

          host.innerHTML = html.join('');
          const badge = q('[data-sp-add-count]');
          /* „žiadne" hovorilo nepravdu: krok nesie aj kotvenie a odkvap, ktoré
             zvolené vždy sú. Keď zákazník nepridal žiadny doplnok, ukáže sa
             prvé prevedenie z krokových volieb, nie prázdno. */
          if (badge) {
            let text = count ? `${count} vybraté` : 'žiadne';
            if (!count && PICKS_DOPLNKY.length) {
              const g0 = PICKS_DOPLNKY[0];
              const o0 = g0.opts.find((o) => o.id === state.picks[g0.id]) || g0.opts[0];
              if (o0) text = o0.t;
            }
            badge.textContent = text;
          }
        };

        /* Run the roof to a position rather than snapping to it. The travel
           is paced like the real thing - a couple of seconds end to end - and a
           part run takes proportionally less. Only the drawing is refreshed
           each frame; nothing about the price depends on where the blades are. */
        const MOVER = {
          louver: { get: () => state.louverT, set: (v) => { state.louverT = v; } },
          side: {
            get: () => (state.sideOpen[state.activeSide] || 0),
            set: (v) => { state.sideOpen[state.activeSide] = v; }
          },
          /* „Zavrieť všetko" a „Otvoriť všetko" majú byť vidieť. Skok na
             koncovú polohu je z pohľadu zákazníka len iný obrázok — a práve
             to plynulé prebehnutie je na bioklimatickej pergole to, čo
             predáva. Jeden kanál hýbe strechou aj všetkými pohyblivými
             stranami naraz, takže je to jeden pohyb konštrukcie, nie štyri
             skoky za sebou. */
          all: {
            /* Pozor na to, čo tu vracia `get`. Kým to bol priemer strechy a
               bokov, `runMover` z neho vypočítal štart pohybu — a keďže
               `set` priradí rovnakú hodnotu všetkému, strecha v prvom snímku
               skočila na ten priemer a až odtiaľ sa rozbehla. Presne to bol
               ten divný poskok pri „Zavrieť všetko" a dôvod, prečo bol pohyb
               hotový skôr, než ho stihol niekto vidieť.

               Teraz vracia hodnotu strechy, takže trvanie aj štart sedia s
               tým, čo je najviac vidieť, a každá strana si dobehne po svojej
               vlastnej dráhe z miesta, kde práve bola. */
            zaciatky: null,
            /* Bez lamiel (Soltec carport či prestrešenie so ZIP) strecha nemá
               čím hýbať a beh ťahá najvzdialenejšia strana: od nej sa ráta
               trvanie aj podiel dráhy. Inak by „Zavrieť všetko" pri strechu
               na nule skočilo rovno na koniec, bez pohybu. */
            lamely: () => Boolean(cfgRoot.querySelector('[data-sp-louver-range]')),
            postup: 0,
            zapamataj: () => {
              const z = { strecha: state.louverT, boky: {} };
              Object.keys(state.sides).forEach((k) => {
                if (SIDE_MOVES[state.sides[k]]) z.boky[k] = state.sideOpen[k] || 0;
              });
              if (!MOVER.all.lamely()) {
                const ciel = MOVER.all.ciel;
                z.strecha = Object.keys(z.boky).reduce((a, k) => (Math.abs(ciel - z.boky[k]) > Math.abs(ciel - a) ? z.boky[k] : a), ciel);
                z.bezLamiel = true;
              }
              MOVER.all.postup = z.strecha;
              MOVER.all.zaciatky = z;
            },
            get: () => (MOVER.all.zaciatky && MOVER.all.zaciatky.bezLamiel ? MOVER.all.postup : state.louverT),
            set: (v) => {
              const z = MOVER.all.zaciatky;
              MOVER.all.postup = v;
              if (!z || !z.bezLamiel) state.louverT = v;
              if (!z) {
                Object.keys(state.sides).forEach((k) => {
                  if (SIDE_MOVES[state.sides[k]]) state.sideOpen[k] = v;
                });
                return;
              }
              /* Podiel prejdenej dráhy strechy prenesieme na každý bok zvlášť. */
              const rozsah = MOVER.all.ciel - z.strecha;
              const podiel = Math.abs(rozsah) < 1e-4 ? 1 : (v - z.strecha) / rozsah;
              Object.keys(z.boky).forEach((k) => {
                state.sideOpen[k] = z.boky[k] + (MOVER.all.ciel - z.boky[k]) * podiel;
              });
            },
            ciel: 0
          }
        };

        const syncLouverReadout = () => {
          cfgRoot.querySelectorAll('[data-sp-louver]').forEach((b) => b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.spLouver) - state.louverT) < 0.02)));
          const r = cfgRoot.querySelector('[data-sp-louver-range]');
          if (r && document.activeElement !== r) r.value = String(Math.round(state.louverT * 100));
          const pct = cfgRoot.querySelector('[data-sp-louver-pct]');
          if (pct) pct.textContent = state.louverT < 0.02 ? 'zatvorené'
            : state.louverT > 0.98 ? 'otvorené' : Math.round(state.louverT * 100) + ' %';
        };
        const syncLouver = () => { syncLouverReadout(); syncSideMove(); };

        /* the same three readouts for whichever side is being worked on */
        const syncSideMove = () => {
          const host = cfgRoot.querySelector('[data-sp-side-move]');
          if (!host) return;
          const v = MOVER.side.get();
          const r = host.querySelector('[data-sp-side-range]');
          if (r && document.activeElement !== r) r.value = String(Math.round(v * 100));
          const pct = host.querySelector('[data-sp-side-pct]');
          if (pct) pct.textContent = v < 0.02 ? 'zatvorené' : v > 0.98 ? 'odsunuté' : Math.round(v * 100) + ' %';
        };

        /* Ťahanie posuvníka volalo `renderAll()`, čo znovu poskladá celý
           bočný panel — dlaždice, farby, doplnky, ceny — a až potom kresbu.
           Pri veľkej pergole to na jeden ťah prstom neprejde v jednom snímku
           a posuvník sekal, alebo sa zdalo, že vôbec nereaguje. Od polohy
           krídel ani lamiel nezávisí žiadna cena, takže počas ťahania stačí
           prekresliť scénu a dopísať percentá. */
        /* Snímok nemusí prísť — v skrytej karte prehliadač rAF nespustí vôbec.
           Bez záložného časovača by posuvník aj beh ticho nič neurobili, presne
           ako to už rieši  o kus vyššie. */
        let stagePending = 0, stageTimer = 0;
        const scheduleStage = () => {
          // Keep interactive frames light, then resolve the identical geometry
          // at full detail once input stops. No part or pose changes on settle.
          motionDetail = true;
          window.clearTimeout(detailTimer);
          /* Časovač meria čas, ale rozhodovať má vstup. Na pomalom stroji trvá
             snímok dlhšie než tých 160 ms, takže časovač stihol dobehnúť medzi
             dvoma pohybmi myši, prepol kreslenie späť na plné rozlíšenie a
             ďalší snímok bol ešte pomalší — a ten ešte pomalší. Otáčanie tak
             bežalo celé v ostrom rozlíšení, presne naopak, než sa zamýšľalo.
             Kým je ukazovateľ dole, doostrenie sa nenaplánuje vôbec. */
          if (!interacting) detailTimer = window.setTimeout(() => {
            motionDetail = false;
            drawStage();
          }, 160);
          if (stagePending) return;
          stagePending = 1;
          const run = () => {
            if (!stagePending) return;
            stagePending = 0;
            window.clearTimeout(stageTimer);
            drawStage();
            syncSideMove();
            syncLouverReadout();
          };
          window.requestAnimationFrame(run);
          /* Záloha len pre skrytú kartu, kde rAF nepríde. Pri 60 ms na
             pomalšej grafike časovač predbiehal snímok prehliadača a
             kreslilo sa mimo rytmu displeja — pohyb lamiel trhal. */
          stageTimer = window.setTimeout(run, document.hidden ? 60 : 250);
        };

        let louverRun = 0, moverTimer = 0;
        const stopAutomatedMove = () => {
          if (louverRun) cancelAnimationFrame(louverRun);
          if (moverTimer) window.clearTimeout(moverTimer);
          louverRun = 0; moverTimer = 0;
        };
        const runMover = (ch, target, immediate) => {
          const M = MOVER[ch];
          const to = Math.max(0, Math.min(1, target));
          if (louverRun) { cancelAnimationFrame(louverRun); louverRun = 0; }
          if (moverTimer) { window.clearTimeout(moverTimer); moverTimer = 0; }
          if (ch === 'all') { MOVER.all.ciel = to; MOVER.all.zapamataj(); }
          const from = M.get();
          if (immediate || reducedMotion || Math.abs(to - from) < 0.005) {
            M.set(to);
            drawStage();
            syncSideMove();
            syncLouverReadout();
            return;
          }
          const ms = 420 + Math.abs(to - from) * 1900;
          const t0 = (window.performance || Date).now();
          const step = (now) => {
            const k = Math.min(1, ((now || (window.performance || Date).now()) - t0) / ms);
            /* Pohon lamely sa rozbieha aj dobrzďuje. Doterajšie 1-(1-k)^3 malo
               najvyššiu rýchlosť hneď v prvom snímku, takže strecha vyrazila
               trhnutím a potom sa dlho doťahovala. Smootherstep má nulovú
               rýchlosť aj zrýchlenie na oboch koncoch: rozbeh je mäkký,
               najviac dráhy prejde v strede a posledné stupne zatvárania
               dosadnú pokojne, bez dorážania. */
            const e = k * k * k * (k * (k * 6 - 15) + 10);
            const value = from + (to - from) * e;
            const finished = k >= 1 || Math.abs(to - value) <= 1e-6;
            M.set(finished ? to : value);
            scheduleStage();
            /* Počas behu má posuvník aj percentá bežať s ním, inak to vyzerá,
               že sa ovládanie prebralo až na konci. */
            syncSideMove();
            syncLouverReadout();
            if (!finished) {
              louverRun = requestAnimationFrame(step);
              window.clearTimeout(moverTimer);

              return;
            }
            louverRun = 0;
            window.clearTimeout(moverTimer);
            moverTimer = 0;
            M.set(to);
            window.clearTimeout(detailTimer);
            motionDetail = false;
            /* Beh končil prestavbou celého panela. Tá prejde aj cez ,
               takže posledný snímok behu a to, čo ostane na obrazovke, nie je tá istá
               geometria — lamely na konci každého zatvorenia poskočili. Od polohy
               lamiel ani krídel nezávisí nič v paneli okrem čísel, ktoré dopíšeme sami. */
            drawStage();
            syncSideMove();
            syncLouverReadout();
          };
          louverRun = requestAnimationFrame(step);

        };

        /* Vonkajšia nadstavba (tlačidlá „Zavrieť všetko" / „Otvoriť všetko")
           nemá na `runMover` dosah, tak si ho vypýta udalosťou. */
        cfgRoot.setAttribute('data-sp-move-hook', '1');
        cfgRoot.addEventListener('sp:move', (e) => {
          const d = e.detail || {};
          if (!MOVER[d.channel]) return;
          runMover(d.channel, Number(d.to));
        });

        /* Holding turns the blades at the pace of the real thing until the
           button comes up or the roof reaches its stop. */
        const TRAVEL_MS = 2100;
        let hold = 0, holdDir = 0, holdLast = 0, holdFrom = 0, holdCh = 'louver';
        const clockNow = () => ((window.performance && window.performance.now) ? window.performance.now() : Date.now());
        const holdStep = (now) => {
          const t = now || clockNow();
          const dt = Math.min(64, t - holdLast);
          holdLast = t;
          const M = MOVER[holdCh];
          const v = Math.max(0, Math.min(1, M.get() + (holdDir * dt) / TRAVEL_MS));
          M.set(v);
          drawStage();
          syncLouver();
          if ((holdDir > 0 && v >= 1) || (holdDir < 0 && v <= 0)) { stopHold(); return; }
          hold = requestAnimationFrame(holdStep);
        };
        const stopHold = (commitTap = false) => {
          if (!hold) return;
          cancelAnimationFrame(hold);
          hold = 0;
          if (commitTap && clockNow() - holdFrom < 200) { runMover(holdCh, MOVER[holdCh].get() + holdDir * 0.14); return; }
          holdDir = 0;
          /* Finishing a Soltec motion changes only moving geometry/readouts.
             Do not rebuild the entire configurator UI at pointer release. */
          if (model().kvGeom) renderAll();
          else { drawStage(); syncLouver(); }
        };
        const startHold = (dir, ch) => {
          if (hold) return;
          if (louverRun) { cancelAnimationFrame(louverRun); louverRun = 0; }
          holdCh = ch || 'louver';
          holdDir = dir;
          holdFrom = holdLast = clockNow();
          hold = requestAnimationFrame(holdStep);
        };

        /* Doplnok, ktorý v modeli nevidno, mení len cenu a zoznam: 3D sa
           neprekresľuje, takže sa na ňom nemôže pohnúť ani odtieň. */
        let bezKresby = false;
        const renderAll = () => {
          /* Horná lišta webu hovorí o vlastnej výrobe. Pri Soltecu to neplatí,
             tak ju podľa zvoleného modelu prepne CSS (data-kv-znacka). */
          if (model().kvGeom) delete cfgRoot.dataset.kvZnacka; else cfgRoot.dataset.kvZnacka = 'soltec';
          clampIdx();
          if (zrusVyplnPodBoxom()) { bezKresby = false; buildSideOpts(); }
          const m = model();
          cfgRoot.querySelectorAll('[data-sp-model]').forEach((b) => {
            b.setAttribute('aria-pressed', String(b.dataset.spModel === state.model));
            /* Cena aj dosah sa prepisujú pri každom posune posuvníka — v tom
               je celý zmysel poradia „najprv rozmer": pri modeli stojí číslo
               pre rozmer, ktorý zákazník práve drží, nie pre nejaký iný. */
            const cenaEl = b.querySelector('.sp-modelgrid__cena');
            if (!cenaEl) return;
            const r = modelReach(b.dataset.spModel, chceny.w || undefined, chceny.l || undefined);
            b.classList.toggle('is-short', rozmerVybrany && !r.ok);
            cenaEl.textContent = cenaKarty(b.dataset.spModel, r);
          });
          cfgRoot.querySelectorAll('[data-sp-place]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.spPlace === state.placement)));
          syncLouver();
          /* „Zavrieť všetko / Otvoriť všetko" (koverta-cfg-enhance.js) patrí
             všade, kde sa niečo hýbe: lamely strechy alebo aspoň jedna
             pohyblivá strana — ZIP roleta či posuvné panely aj na carporte
             a prestrešení, nielen na bioklimatickej pergole. */
          if (cfgRoot.querySelector('[data-sp-louver-range]')
              || Object.keys(state.sides).some((k) => SIDE_MOVES[state.sides[k]])) cfgRoot.setAttribute('data-sp-pohyb', '1');
          else cfgRoot.removeAttribute('data-sp-pohyb');
          /* Pri jedinom modeli krok s jeho výberom neexistuje; popis dielov
             sa vypisuje pod rozmerom, tak sa oba ciele hľadajú opatrne. */
          const modelVal = q('[data-sp-model-val]');
          if (modelVal) modelVal.textContent = m.label;
          const modelNote = q('[data-sp-model-note]');
          if (modelNote) modelNote.textContent = (m.louver
            ? `Profil ${m.profile}, lamela ${m.louver}, stĺpy ${m.post}. Najväčší rozmer ${area1.format(m.maxW / 1000)} × ${area1.format(m.maxL / 1000)} m.`
            : `Profil ${m.profile}, stĺpy ${m.post}. Najväčší rozmer ${area1.format(m.maxW / 1000)} × ${area1.format(m.maxL / 1000)} m.`)
            /* Keď výška nie je voľba, musí byť aspoň napísaná — inak zákazník
               nevie, ako vysoko pod prístreškom prejde. */
            + (m.fixedHeight ? ` Svetlá výška pod rámom ${mm(Number(m.fixedHeight))}.` : '');
          if (modelNote && m.kvGeom) modelNote.textContent = kvMeasured()
            ? 'Zobrazená zostava: rovnaké stĺpy 100 × 100 mm v rohoch aj v strede, výška pod rámom 2 398 mm.'
            : 'Prierez a rozmiestnenie stĺpov závisia od konkrétnej zostavy. Nosnú konštrukciu a kotvenie potvrdíme pri návrhu.';
          syncSliders();
          /* Voľba a model sú tá istá vec z dvoch strán — drž ich v páre. */
          PICKS_ROZMER.forEach((g) => {
            const o = g.opts.find((x) => x.model === state.model);
            if (o) state.picks[g.id] = o.id;
          });
          buildSizePicks();
          const hint = q('[data-sp-posts-hint]');
          const lay = postLayout();
          if (lay.n > 2) {
            hint.hidden = false;
            hint.textContent = m.postsPerSide
              ? `Táto varianta stojí na ${lay.n} stĺpoch na každej strane, spolu ${postCount()}. Krajné stoja v rohoch.`
              : `Táto dĺžka potrebuje ${lay.n} stĺpy na každej strane, spolu ${postCount()}. Krajné stoja v rohoch.`;
          } else hint.hidden = true;
          q('[data-sp-frame-val]').textContent = state.frameColor.name;
          const lvEl = q('[data-sp-louver-val]');
          if (lvEl) lvEl.textContent = state.louverColor.name;
          if (!placesBuilt) { buildPlaces(); placesBuilt = true; }
          buildColors(q('[data-sp-frame-colors]'), state.frameColor, 'spFrameColor');
          const louverHost = q('[data-sp-louver-colors]');
          if (louverHost) buildColors(louverHost, state.louverColor, 'spLouverColor');
          buildNudgers();
          buildRoofFinishes();
          buildRoofSkins();
          buildKvStrecha();
          buildLoads();
          syncCarPick();
          buildSideOpts();
          buildAddons();
          const areaM2 = (widthMM() / 1000) * (lengthMM() / 1000);
          q('[data-sp-dims]').innerHTML = `<b>${m.label}</b> · ${mm(widthMM())} × ${mm(lengthMM())} · výška ${mm(state.height)} · ${area1.format(areaM2)} m² · ${postCount()} ${postCount() === 1 ? 'stĺp' : postCount() > 1 && postCount() < 5 ? 'stĺpy' : 'stĺpov'}` + (m.lamellas ? ` · ${m.lamellas[state.length]} lamiel` : '');
          const { lines, total, open } = priceLines();
          const zakladZnamy = lines[0] && lines[0].v !== null;
          const bezCeny = jeNaMieru() || !zakladZnamy;
          q('[data-sp-total]').textContent = bezCeny ? 'Cena na vyžiadanie' : open ? `od ${money.format(total)} €` : `${money.format(total)} €`;
          const mini = q('[data-sp-mini-total]');
          if (mini) mini.textContent = bezCeny ? 'Cena na vyžiadanie' : (open ? 'od ' : '') + money.format(total) + ' €';
          cfgRoot.toggleAttribute('data-sp-na-mieru', jeNaMieru());
          root.toggleAttribute('data-sp-na-mieru', jeNaMieru());
          const host = q('[data-sp-lines]');
          host.textContent = '';
          lines.forEach((ln) => {
            const li = document.createElement('li');
            li.innerHTML = `<span>${ln.k}</span><b>${ln.vCene ? 'v cene' : ln.coskoro ? 'čoskoro' : ln.v === null ? 'na nacenenie' : money.format(ln.v) + ' €'}</b>`;
            host.appendChild(li);
          });
          if (REF) {
            /* Model-specific shot first where the source confirms the model,
               then the installation photographs for this page. */
            const own = REF[state.model];
            const shots = (own ? [own] : []).concat(REF._shots || [])
              .filter((s, i, all) => s && all.findIndex((o) => o.src === s.src) === i);
            const fig = q('[data-sp-ref]');
            const img = q('[data-sp-ref-img]'), cap = q('[data-sp-ref-cap]'), num = q('[data-sp-ref-count]');
            if (fig && shots.length) {
              if (refIdx >= shots.length) refIdx = 0;
              const shot = shots[refIdx];
              fig.hidden = false;
              if (img.getAttribute('src') !== shot.src) { img.src = shot.src; }
              img.alt = shot.cap;
              // only claim the model where the source folder confirmed it
              cap.textContent = shot.cap;
              if (num) num.textContent = (refIdx + 1) + '/' + shots.length;
              const nav = fig.querySelector('.sp-ref__nav');
              if (nav) nav.hidden = shots.length < 2;
            } else if (fig) fig.hidden = true;
          }
          const chartMarker = root.querySelector('[data-sp-chart-marker]');
          if (chartMarker) {
            const CX0 = 72, CX1 = 830, CY0 = 30, CY1 = 504, CML = 9.6, CMW = 6.6;
            const cx = CX0 + (lengthMM() / 1000 / CML) * (CX1 - CX0);
            const cy = CY1 - (widthMM() / 1000 / CMW) * (CY1 - CY0);
            chartMarker.style.display = '';
            chartMarker.querySelector('[data-sp-mx]').setAttribute('x1', cx);
            chartMarker.querySelector('[data-sp-mx]').setAttribute('x2', cx);
            chartMarker.querySelector('[data-sp-my]').setAttribute('y1', cy);
            chartMarker.querySelector('[data-sp-my]').setAttribute('y2', cy);
            chartMarker.querySelector('[data-sp-mc]').setAttribute('cx', cx);
            chartMarker.querySelector('[data-sp-mc]').setAttribute('cy', cy);
          }
          planujZapisZostavy();
          if (!bezKresby) drawStage();
          bezKresby = false;
        };

        /* ---------------------------------------------------------- events */
        const clampToModel = () => {
          const m = model();
          clampIdx();
          /* Rozmery obmedzuje len cenník (str. 28: SL 240/60 až 6 × 9,319 m).
             Limit 40 m² z technickej strany 29 platí pre zostavu na 6 stĺpoch,
             väčšie rozmery majú v cenníku povinný medziľahlý stĺp. */
          if (m.maxArea && m.widths && widthMM() * lengthMM() > m.maxArea * 1000000) {
            const maxWidthByArea = Math.floor((m.maxArea * 1000000) / lengthMM());
            state.widthValue = Math.max(m.widths[0], Math.min(state.widthValue, maxWidthByArea));
          }
          clampIdx();
        };
        cfgRoot.addEventListener('change', (event) => {
          const el = event.target.closest('[data-sp-add-on]');
          if (!el) return;
          const key = el.dataset.spAddOn;
          const on = el.checked;
          if (key === 'box') state.box.on = on;
          else if (key === 'ceiling') state.ceiling = on ? (state.ceiling === 'none' ? (ceilingOptions()[0] || { key: 'alu' }).key : state.ceiling) : 'none';
          else if (key === 'led') state.ledSet.on = on;
          else if (key.indexOf('x-') === 0) {
            if (key === 'x-roof') {
              state.extrasOpen.roof = on;
              if (!on) (BIO.roofOpt || []).forEach((it) => { delete state.extras[it.id]; });
              scheduleRender();
              return;
            }
            const g = (BIO.extras || []).find((x) => 'x-' + x.id === key);
            if (!g) return;
            state.extrasOpen[g.id] = on;
            if (!on) g.items.forEach((it) => { delete state.extras[it.id]; });
          }
          else if (key === 'anchor') state.anchor = on ? (state.anchor === 'none' ? 'galv' : state.anchor) : 'none';
          else if (key === 'sensors') { if (!on) state.sensors = { wind: false, rain: false, temp: false, snow: false, presence: false }; else state.sensors.wind = true; }
          scheduleRender();
        });

        cfgRoot.addEventListener('pointerdown', (event) => {
          const b = event.target.closest('[data-sp-louver-hold]');
          if (!b) return;
          event.preventDefault();
          startHold(Number(b.dataset.spLouverHold), b.dataset.spHoldCh);
        });
        cfgRoot.addEventListener('keydown', (event) => {
          if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return;
          const b = event.target.closest && event.target.closest('[data-sp-louver-hold]');
          if (!b) return;
          event.preventDefault();
          startHold(Number(b.dataset.spLouverHold), b.dataset.spHoldCh);
        });
        cfgRoot.addEventListener('keyup', (event) => {
          if ((event.key === ' ' || event.key === 'Enter') && event.target.closest && event.target.closest('[data-sp-louver-hold]')) stopHold(true);
        });
        document.addEventListener('visibilitychange', () => { if (document.hidden) stopHold(); });
        window.addEventListener('pointerup', () => stopHold(true));
        window.addEventListener('pointercancel', () => stopHold(false));
        window.addEventListener('blur', () => stopHold(false));

        const poslednySuhrn = new WeakMap();
        cfgRoot.addEventListener('click', (event) => {
          const t = event.target.closest('button, [data-sp-side]');
          if (t && t.dataset.spLouverHold) return;   // the hold handled it
          if (!t || !cfgRoot.contains(t)) return;
          let novyModel = t.dataset.spModel || null;
          if (t.dataset.spRoofSkin) {
            /* Krytina z druhej rady prepne model (pozri buildRoofSkins). */
            const sklo = t.dataset.spRoofSkin !== 'iso';
            if ((model().glazed === true) !== sklo) {
              novyModel = parKrytiny(sklo);
              if (!novyModel || !krytinaDosiahne(novyModel)) return;
            }
            if (sklo) state.roofSkin = Math.max(0, Math.min(ROOF_SKINS.length - 1, Number(t.dataset.spRoofSkin)));
          }
          if (novyModel) {
            state.model = novyModel;
            ['front', 'rear', 'left', 'right'].forEach((k) => { if (!kvStenaSmie(k)) state.sides[k] = 'open'; });
            refIdx = 0;
            /* Vybraný rozmer zostáva aj po zmene modelu — zákazník klikol na
               cenu pre tento rozmer. Čo model nedosiahne, stiahne clampToModel. */
            if (!t.dataset.spRoofSkin) { if (rozmerVybrany) prenesRozmer(); else openingSize(); }
            clampToModel();
            const allowedBoxFinishes = boxFinishOptions();
            if (!allowedBoxFinishes.some((item) => item.key === state.box.fin)) {
              state.box.fin = (allowedBoxFinishes[0] || { key: 'iso' }).key;
            }
          } else if (t.dataset.spPlace) {
            state.placement = t.dataset.spPlace;
            ['front', 'rear', 'left', 'right'].forEach((k) => { if (!kvStenaSmie(k)) { state.sides[k] = 'open'; state.sideOpen[k] = 0; } });
          } else if (t.dataset.spLouver) {
            runMover('louver', Number(t.dataset.spLouver));
            return;
          } else if (t.dataset.spSide) {
            state.activeSide = t.dataset.spSide;
          } else if (t.dataset.spSideOpt) {
            if (t.dataset.spSideOpt !== 'open' && ((state.sides[state.activeSide] === 'open'
                && kvSteny().length >= kvMaxStien()) || !kvStenaSmie(state.activeSide))) return;
            state.sides[state.activeSide] = t.dataset.spSideOpt;
            state.sideOpen[state.activeSide] = 0;
          } else if (t.dataset.spIneRal) {
            const c = najdiFarbu(t.dataset.spIneRal);
            if (c) { if (t.dataset.spIneKam === 'louver') state.louverColor = c; else state.frameColor = c; }
          } else if (t.dataset.spFrameColor) {
            state.frameColor = BIO.colors[Number(t.dataset.spFrameColor)];
          } else if (t.dataset.spRoofFinish) {
            state.roofFinish = Math.max(0, Math.min(ROOF_FINISHES.length - 1, Number(t.dataset.spRoofFinish)));
          } else if (t.dataset.spNudge && t.dataset.spNudgeDir) {
            nudge(t.dataset.spNudge, Number(t.dataset.spNudgeDir));
            return;
          } else if (t.dataset.spKvStrecha) {
            state.kvStrecha = t.dataset.spKvStrecha === 'panel' ? 'panel' : 'trapez';
          } else if (t.dataset.spRoofSkin) {
            /* spracované vyššie */
          } else if (t.dataset.spLouverColor) {
            state.louverColor = BIO.colors[Number(t.dataset.spLouverColor)];
          } else if (t.dataset.spRefStep) {
            const shots = ((REF && REF[state.model]) ? 1 : 0) + ((REF && REF._shots) ? REF._shots.length : 0);
            refIdx = (refIdx + Number(t.dataset.spRefStep) + shots) % Math.max(1, shots);
          } else if (t.dataset.spAddOpt) {
            const i = Number(t.dataset.spAddI);
            const opt = t.dataset.spAddOpt;
            if (opt === 'boxw') { const o = boxWidths()[i]; if (!o || !o.ok) return; state.box.w = i; }
            else if (opt === 'boxd') { const o = boxDepths()[i]; if (!o || !o.ok) return; state.box.d = i; }
            else if (opt === 'boxf') state.box.fin = (boxFinishOptions()[i] || boxFinishOptions()[0]).key;
            else if (opt === 'ceil') state.ceiling = (ceilingOptions()[i] || ceilingOptions()[0]).key;
            else if (opt === 'ledt') state.ledSet.type = ['warm', 'neutral', 'rgb'][i];
            else if (opt === 'ledl') state.ledSet.len = i;
            else if (opt === 'anch') state.anchor = ['galv', 'coated', 'inox'][i];
            else if (opt.indexOf('pick:') === 0) {
              const g = PICKS.find((x) => x.id === opt.slice(5));
              const o = g && g.opts[i];
              if (o) {
                state.picks[g.id] = o.id;
                /* Voľba počtu stĺpov je iný model: má vlastný cenník, vlastné
                   rady stĺpov aj väznice. Rozmer sa prenesie a orežе sa na to,
                   čo nový cenník publikuje. */
                if (o.model && BIO.models[o.model] && o.model !== state.model) {
                  state.model = o.model;
                  ['front', 'rear', 'left', 'right'].forEach((k) => { if (!kvStenaSmie(k)) state.sides[k] = 'open'; });
                  clampIdx();
                }
              }
            }
          } else if (t.dataset.spAddSensor) {
            const k = t.dataset.spAddSensor;
            state.sensors[k] = !state.sensors[k];
          } else if (t.dataset.spX) {
            const id = t.dataset.spX;
            let cap = 9;
            (BIO.extras || []).forEach((g) => g.items.forEach((it) => { if (it.id === id) cap = it.max || 9; }));
            (BIO.roofOpt || []).forEach((it) => { if (it.id === id) cap = 40; });
            const q = Math.max(0, Math.min(cap, (state.extras[id] || 0) + Number(t.dataset.spXd)));
            if (q) state.extras[id] = q; else delete state.extras[id];
            bezKresby = !/^kv-/.test(id);
          } else if (t.dataset.spLed) {
            state.ledSet.qty = Math.max(1, Math.min(12, (state.ledSet.qty || 1) + Number(t.dataset.spLed)));
            state.ledSet.on = true;
          } else if (t.hasAttribute('data-sp-cfg-quote')) {
            const message = najdi('textarea[name="contact[body]"]');
            const { lines, total, open } = priceLines();
            const chosen = ['front', 'rear', 'left', 'right']
              .filter((s) => state.sides[s] !== 'open')
              .map((s) => {
                const opt = SIDE_OPTS.find((o) => o.id === state.sides[s]);
                /* Sklenené panely zatiaľ nemontujeme: dopyt to musí povedať,
                   inak by obchodník čítal cenu ako cenu aj za ne. */
                return `${SIDE_LABEL[s]}: ${opt.label}${opt.coskoro ? ' (čoskoro v ponuke, nie je v cene)' : ''}`;
              });
            const product = BIO.product || (BIO.page === 'carport' ? 'prístrešok pre auto Soltec'
              : BIO.page === 'canopy' ? 'prístrešok Soltec'
              : 'bioklimatickú pergolu Soltec');
            const picked = [];
            (BIO.extras || []).concat([{ items: BIO.roofOpt || [] }]).forEach((g) => (g.items || []).forEach((it) => {
              const n = state.extras[it.id];
              if (n) picked.push(it.label + (n > 1 ? ` × ${n}` : ''));
            }));
            const sensorLabel = { wind: 'vietor', rain: 'dážď', temp: 'teplota', snow: 'sneh', presence: 'prítomnosť' };
            const sensorsOn = Object.keys(state.sensors).filter((k) => state.sensors[k]);
            const anchorLabel = { galv: 'galvanizované', coated: 'galvanizované + náter', inox: 'nerez' };
            const summary = [
              /* Pri jedinom modeli je jeho názov a názov výrobku to isté —
                 „oceľový prístrešok Koverta Prístrešok Koverta" bola veta,
                 ktorú dostal obchodník v každom dopyte. */
              ONE_MODEL ? `Mám záujem o ${product}.` : `Mám záujem o ${product} ${model().label}.`,
              `Rozmer ${mm(widthMM())} × ${mm(lengthMM())}, výška ${mm(state.height)}.`,
              model().roof === 'panel'
                ? `Konštrukcia ${state.frameColor.name} (${state.frameColor.ral}).`
                : `Konštrukcia ${state.frameColor.name} (${state.frameColor.ral}), lamely ${state.louverColor.name} (${state.louverColor.ral}).`,
              model().roof === 'panel' && model().glazed !== true && model().roofKit !== 'koverta'
                ? `Strešný ISO panel: vrch ${ROOF_FINISHES[state.roofFinish].top}, spodná strana ${ROOF_FINISHES[state.roofFinish].bottom}.` : '',
              /* Krytina G nie je v cene, tak to dopyt musí povedať — inak by
                 obchodník posielal ponuku, ktorú zákazník čítal ako úplnú. */
              roofSkin()
                ? `Krytina strechy: ${roofSkin().label.toLowerCase()}, ${roofSkin().about} Nosný profil ${roofSkin().sec}. Cenník ju neuvádza sumou, oceňuje sa individuálne pre každý projekt.` : '',
              /* Prístrešok Koverta sa neumiestňuje voľbou — krok s riešením
                 nemá, tak by veta tvrdila niečo, čo zákazník nevybral. */
              ONE_MODEL ? '' : `Umiestnenie: ${placement().tip == null ? '' : 'TYP ' + placement().tip + ', '}${placement().label}.`,
              chosen.length ? `Strany: ${chosen.join('; ')}.` : 'Všetky strany otvorené.',
              state.box.on && boxPrice() ? `Zadný box: ${mm(boxPrice().w)} × ${mm(boxPrice().d)}, ${boxFinishLabel()}, ${state.frameColor.name} (${state.frameColor.ral}).` : '',
              state.ceiling !== 'none' && ceilingOptions().length
                ? `Dekoratívny strop: ${state.ceiling === 'wood' ? 'drevené lamely' : 'ALU lamely'}, ${area1.format(ceilingArea())} m².` : '',
              state.ledSet.on
                ? `LED osvetlenie: ${state.ledSet.qty} ks, ${{ warm: 'teplá biela', neutral: 'neutrálna', rgb: 'RGB' }[state.ledSet.type]}, ${mm(Number(['500', '1000', '1500'][state.ledSet.len]))}.` : '',
              sensorsOn.length ? `Senzory: ${sensorsOn.map((k) => sensorLabel[k] || k).join(', ')}.` : '',
              state.anchor !== 'none' ? `Vonkajšie kotvenie: ${anchorLabel[state.anchor] || state.anchor}.` : '',
              picked.length ? `Ďalšie doplnky: ${picked.join('; ')}.` : '',
              /* Kotvenie a odkvap zákazník vyberá, ale do dopytu sa nedostali —
                 obchodník tak nevedel, čo si na stránke naklikal. */
              ...PICKS.map((g) => {
                const o = g.opts.find((x) => x.id === state.picks[g.id]) || g.opts[0];
                return o ? `${g.title}: ${o.t}.` : '';
              }),
              lines[0] && lines[0].v !== null
                ? `Orientačná cena z konfigurátora: ${open ? 'od ' : ''}${money.format(total)} € ${BIO.priceNote || 'bez DPH'}.`
                : 'Cena zostavy: na individuálne nacenenie.'
            ].filter(Boolean).join('\n');
            if (message) {
              const predosly = poslednySuhrn.get(message);
              const text = (predosly ? message.value.replace(predosly, '') : message.value).trim();
              message.value = [text, summary].filter(Boolean).join('\n\n');
              poslednySuhrn.set(message, summary);
              message.dispatchEvent(new Event('input', { bubbles: true }));
            } else {
              const body = `${summary}\n\nMeno:\nTelefón:\nObec realizácie:`;
              const mailto = `mailto:obchod@koverta.sk?subject=${encodeURIComponent(`Konfigurácia ${BIO.brand || 'Soltec'} ${model().label}`)}&body=${encodeURIComponent(body)}`;
              cfgRoot.dataset.spQuoteHref = mailto;
              if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(body).catch(() => {});
              window.location.href = mailto;
              return;
            }
            const target = najdi('#sp-dopyt');
            if (target) target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
            return;
          } else if (t.hasAttribute('data-kv-custom')) {
            /* Tlačidlo „Potrebujem rozmer na mieru" doteraz nerobilo nič —
               nepočúval ho nikto. Teraz zapíše požiadavku do dopytu a odošle
               ho tou istou cestou ako „Chcem presnú ponuku", takže obchodník
               vidí aj rozmer, od ktorého zákazník vychádzal. */
            const message = najdi('textarea[name="contact[body]"]');
            if (message) {
              const note = 'Potrebujem rozmer na mieru, katalógový najbližšie zodpovedá '
                + `${mm(widthMM())} × ${mm(lengthMM())} mm.`;
              message.value = message.value.trim() ? `${message.value.trim()}\n${note}` : note;
              message.dispatchEvent(new Event('input', { bubbles: true }));
            }
            const qb = cfgRoot.querySelector('[data-sp-cfg-quote]');
            if (qb) qb.click();
            return;
          } else if (t.dataset.spLoadIdx) {
            state.load = Number(t.dataset.spLoadIdx);
          } else if (t.dataset.spGoto) {
            showStep(Number(t.dataset.spGoto));
            return;
          } else if (t.hasAttribute('data-sp-back') || t.hasAttribute('data-sp-next')) {
            if (t.hasAttribute('data-sp-next') && t.dataset.spFinal === '1') {
              const q = cfgRoot.querySelector('[data-sp-cfg-quote]');
              if (q) q.click();
              return;
            }
            showStep(step + (t.hasAttribute('data-sp-next') ? 1 : -1));
            return;
          } else if (t.hasAttribute('data-sp-cfg-open') || t.hasAttribute('data-sp-cfg-close')) {
            setFull(t.hasAttribute('data-sp-cfg-open'));
            return;
          } else if (t.dataset.spCfgTab) {
            const wantQuote = t.dataset.spCfgTab === 'quote';
            cfgRoot.querySelectorAll('[data-sp-cfg-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === t)));
            if (wantQuote) {
              // jump straight to the summary step rather than a separate screen
              showStep(STEPS);
            } else {
              showStep(1, true);
            }
            return;
          } else return;
          renderAll();
        });
        /* Rozmer na mieru zo vrstvy vzhľadu: { w, l } v mm, null ruší. */
        root.addEventListener('sp:namieru', (event) => {
          const d = (event && event.detail) || {};
          const ok = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi) ? Math.round(v) : null;
          const w = ok(Number(d.w), 1000, 12000), l = ok(Number(d.l), 1000, 15000);
          state.naMieru = (w != null || l != null) ? { w, l } : null;
          clampToModel();
          oznacRozmer(Boolean(state.naMieru));
          scheduleRender();
        });
        cfgRoot.addEventListener('input', (event) => {
          const t = event.target;
          if (t.hasAttribute('data-sp-louver-range')) { stopAutomatedMove(); MOVER.louver.set(Number(t.value) / 100); scheduleStage(); return; }
          if (t.hasAttribute('data-sp-side-range')) { stopAutomatedMove(); MOVER.side.set(Number(t.value) / 100); scheduleStage(); return; }
          if (t.hasAttribute('data-sp-w')) { state.widthValue = Number(t.value); if (state.naMieru) state.naMieru.w = null; }
          else if (t.hasAttribute('data-sp-l')) { state.lengthValue = Number(t.value); if (state.naMieru) state.naMieru.l = null; }
          else if (t.hasAttribute('data-sp-h')) state.height = Number(t.value);
          else if (t.hasAttribute('data-sp-anchor')) state.anchor = t.value;
          else return;
          clampToModel();
          if (t.hasAttribute('data-sp-w') || t.hasAttribute('data-sp-l')) oznacRozmer(event.isTrusted, t.hasAttribute('data-sp-w') ? 'w' : 'l');
          scheduleRender();
        });

        let step = 1;
        const showStep = (n, silent) => {
          step = Math.max(1, Math.min(STEPS, n));
          cfgRoot.querySelectorAll('[data-sp-stepno]').forEach((el) => { el.hidden = Number(el.dataset.spStepno) !== step; });
          cfgRoot.querySelectorAll('[data-sp-goto]').forEach((b) => {
            const i = Number(b.dataset.spGoto);
            b.setAttribute('aria-current', String(i === step));
            b.classList.toggle('is-done', i < step);
          });
          const cap = cfgRoot.querySelector('[data-sp-stepcap]');
          const nm = cfgRoot.querySelector('[data-sp-stepname]');
          if (cap) cap.textContent = 'Krok ' + step + ' zo ' + STEPS;
          if (nm) nm.textContent = STEP_NAMES[step - 1] || '';
          const back = cfgRoot.querySelector('[data-sp-back]');
          const next = cfgRoot.querySelector('[data-sp-next]');
          if (back) back.disabled = step === 1;
          if (next) { next.textContent = step === STEPS ? 'Chcem ponuku' : 'Ďalej'; next.dataset.spFinal = step === STEPS ? '1' : ''; }
          /* Vrstva vzhľadu (kv-ui.js) si podľa tejto udalosti prepíše
             tlačidlo „Ďalej: …“ a ukazovateľ krokov. Logiku nemení. */
          try { cfgRoot.dispatchEvent(new CustomEvent('sp:step', { bubbles: true, detail: { step, steps: STEPS, names: STEP_NAMES.slice() } })); } catch (e) {}
          const steps = cfgRoot.querySelector('.sp-steps');
          if (steps) steps.scrollTop = 0;
          /* Vo fullscreene na telefóne a tablete sa posúva celý panel, nie
             kroky samy. Po „Ďalej" dole pod krokom by nový krok začínal mimo
             obrazovky a bolo by vidieť len jeho koniec — panel sa preto vráti
             tak, aby krok začínal hneď pod lištou krokov (na telefóne je
             prilepená, na tablete sa ukáže celá). */
          const sekcia = cfgRoot.closest('.sp-cfg');
          const panelFull = sekcia && sekcia.classList.contains('is-full') && window.matchMedia('(max-width: 989px)').matches
            ? cfgRoot.querySelector('.sp-panel') : null;
          if (panelFull && steps) {
            const rail = panelFull.querySelector('.sp-rail');
            const lepi = rail && window.getComputedStyle(rail).position === 'sticky';
            const kotva = lepi || !rail ? steps : rail;
            const hore = panelFull.getBoundingClientRect().top + (lepi ? rail.offsetHeight : 0) + 8;
            const zaciatok = kotva.getBoundingClientRect().top;
            if (zaciatok < hore) panelFull.scrollTop -= (hore - zaciatok);
          }
          // the visitor must see the step change even if the page scrolled away
          // Only correct the scroll position when the workspace is actually out of
          // view. Pulling the page on every step change felt like being grabbed.
          const stacked = window.matchMedia('(max-width: 989px)').matches;
          const target = stacked ? (cfgRoot.querySelector('.sp-panel') || cfgRoot) : cfgRoot;
          const box = target.getBoundingClientRect();
          const fullyHidden = box.bottom <= 0 || box.top >= window.innerHeight;
          if (fullyHidden && !silent) {
            target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: stacked ? 'start' : 'nearest' });
          }
        };

        const cfgSection = cfgRoot.closest('.sp-cfg');
        const spacer = root.querySelector('[data-sp-cfg-spacer]');
        let lastFocus = null;
        /* Na telefóne (pod 750 px) karta vybavenia a lišta pohľadov stoja pod
           kresbou v toku a vo fullscreene brali okolo 300 px — z iPhonu
           ostalo krokom konfigurátora 56 px a nedalo sa v nich posúvať ani nič
           vybrať. Kým je fullscreen zapnutý, presunú sa preto na začiatok
           panelu krokov: hore ostane len kresba a karta, lišta aj kroky sa
           posúvajú pod ňou. Pri zatvorení sa vrátia presne na pôvodné miesto. */
        const fullStage = cfgRoot.querySelector('.sp-stage');
        const fullPanel = cfgRoot.querySelector('.sp-panel');
        const telefon = window.matchMedia ? window.matchMedia('(max-width: 749px)') : null;
        let presunute = null;
        const fullPresun = () => {
          const chcem = Boolean(cfgSection && cfgSection.classList.contains('is-full') && telefon && telefon.matches);
          if (chcem && !presunute && fullStage && fullPanel) {
            const kusy = Array.from(fullStage.children).filter((el) => el.matches('.sp-scene-dock, .sp-stage__bar'));
            if (!kusy.length) return;
            presunute = kusy.map((el) => ({ el, rodic: el.parentNode, za: el.nextSibling }));
            const pod = document.createElement('div');
            pod.className = 'kv-full-pod';
            kusy.forEach((el) => pod.appendChild(el));
            fullPanel.insertBefore(pod, fullPanel.firstChild);
            fullPanel.scrollTop = 0;
          } else if (!chcem && presunute) {
            const pod = presunute[0].el.parentNode;
            presunute.slice().reverse().forEach((k) => k.rodic.insertBefore(k.el, k.za && k.za.parentNode === k.rodic ? k.za : null));
            if (pod && pod.classList && pod.classList.contains('kv-full-pod') && !pod.children.length) pod.remove();
            presunute = null;
          }
        };
        if (telefon) {
          const zmena = () => { fullPresun(); drawStage(); };
          if (telefon.addEventListener) telefon.addEventListener('change', zmena);
          else if (telefon.addListener) telefon.addListener(zmena);
        }
        const setFull = (on) => {
          if (!cfgSection) return;
          if (on) lastFocus = document.activeElement;
          // hold the page height so leaving full screen does not jump the scroll position
          if (spacer) spacer.style.height = on ? cfgRoot.getBoundingClientRect().height + 'px' : '';
          cfgSection.classList.toggle('is-full', on);
          fullPresun();
          document.documentElement.style.overflow = on ? 'hidden' : '';
          cfgRoot.setAttribute('role', on ? 'dialog' : 'group');
          if (on) cfgRoot.setAttribute('aria-modal', 'true'); else cfgRoot.removeAttribute('aria-modal');
          drawStage();
          const focusTarget = on ? cfgRoot.querySelector('[data-sp-cfg-close]') : lastFocus;
          if (focusTarget && focusTarget.focus) focusTarget.focus({ preventScroll: true });
        };
        document.addEventListener('keydown', (event) => {
          if (event.key === 'Escape' && cfgSection && cfgSection.classList.contains('is-full')) setFull(false);
        });

        // sensible opening configuration: mid width, terrace-sized length
        /* Open on a size someone would actually build. Landing on the smallest
           entry in the price list makes the product look like a bike shelter. */
        const openingSize = () => {
          state.naMieru = null;
          const m = model();
          if (m.widths) {
            const wanted = m.widths.findIndex((v) => v >= 2500);
            state.width = wanted < 0 ? m.widths.length - 1 : wanted;
            state.widthValue = m.widths[state.width];
          } else {
            state.width = 0;
            state.widthValue = m.width;
          }
          let li = m.lengths.findIndex((l) => l >= 5000);
          /* Keď model na päť metrov nedosiahne, otvára sa v spodnej polovici
             zoznamu. Zaokrúhľovaním nahor padol dvojpoložkový zoznam
             záhradného prístreška rovno na maximum a posuvník dĺžky sa už
             nemal kam pohnúť. */
          if (li < 0) li = Math.floor((m.lengths.length - 1) * 0.6);
          state.length = li;
          state.lengthValue = m.lengths[li];
          clampToModel();
        };
        openingSize();
        otvaraciRozmer = widthMM() + 'x' + lengthMM();
        // drag to orbit; the model can be inspected from above and from below
        let dragging = false, lastX = 0, lastY = 0;
        const orbitPointers = new Map();
        let pinchDistance = 0;
        const stageEl = cfgRoot.querySelector('.sp-stage');
        /* Zoom is opt-in so the wheel scrolls the page until enabled.
           Pointer anchoring preserves the inspected detail; reset eases both
           scale and the bounded pan back to the complete model. */
        let zoomOn = false;
        const zoomUI = document.createElement('button');
        const zoomTools=document.createElement('div');
        zoomTools.className='sp-zoom-tools';zoomTools.hidden=true;
        zoomTools.innerHTML='<button type="button" data-zoom-step="out" aria-label="Oddialiť model">−</button><output aria-label="Priblíženie">100 %</output><button type="button" data-zoom-step="in" aria-label="Priblížiť model">+</button><button type="button" data-zoom-step="reset">Celý model</button>';
        let zoomTarget=1,zoomRun=0,zoomAnchor={x:0,y:0},zoomLast=0,setZoomMode=()=>{};
        const syncZoom=()=>{zoomTools.querySelector('output').value=Math.round(manualZoom*100)+' %';};
        const anchorAt=(x,y)=>{const r=canvas.getBoundingClientRect();return {x:(x-r.left)/r.width-.5,y:(y-r.top)/r.height-.5};};
        const applyZoom=value=>{
          const ratio=value/manualZoom;
          zoomPan.x=zoomAnchor.x-(zoomAnchor.x-zoomPan.x)*ratio;
          zoomPan.y=zoomAnchor.y-(zoomAnchor.y-zoomPan.y)*ratio;
          manualZoom=value;
          const limit=Math.max(0,manualZoom-1)*.55;
          zoomPan.x=Math.max(-limit,Math.min(limit,zoomPan.x));zoomPan.y=Math.max(-limit,Math.min(limit,zoomPan.y));
          syncZoom();scheduleStage();
        };
        const setZoom=(value,anchor={x:0,y:0},immediate=false)=>{
          zoomTarget=Math.max(.75,Math.min(3.5,value));zoomAnchor=anchor;
          if(immediate||reducedMotion){if(zoomRun)cancelAnimationFrame(zoomRun);zoomRun=0;applyZoom(zoomTarget);return;}
          if(zoomRun)return;zoomLast=performance.now();
          const tick=now=>{const dt=Math.min(50,now-zoomLast);zoomLast=now;
            if(Math.abs(Math.log(zoomTarget/manualZoom))<.001){zoomRun=0;applyZoom(zoomTarget);return;}
            applyZoom(Math.exp(Math.log(manualZoom)+(Math.log(zoomTarget)-Math.log(manualZoom))*(1-Math.exp(-dt/55))));
            zoomRun=requestAnimationFrame(tick);
          };zoomRun=requestAnimationFrame(tick);
        };
        if (stageEl) {
          zoomUI.type = 'button';
          zoomUI.className = 'sp-zoom';
          zoomUI.setAttribute('data-sp-zoom-toggle', '');
          zoomUI.setAttribute('aria-pressed', 'false');
          zoomUI.setAttribute('aria-label', 'Zapnúť priblíženie modelu');
          zoomUI.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 20.5 20.5M7.8 10.5h5.4M10.5 7.8v5.4"/></svg><span>Priblížiť</span>';
          stageEl.appendChild(zoomUI);stageEl.appendChild(zoomTools);
          setZoomMode = (on) => {
            zoomOn = on;zoomTools.hidden=!on;
            zoomUI.setAttribute('aria-pressed', String(on));
            zoomUI.setAttribute('aria-label', on ? 'Vypnúť priblíženie modelu' : 'Zapnúť priblíženie modelu');
            if (!on) {setZoom(1);}
          };
          zoomUI.addEventListener('click', () => setZoomMode(!zoomOn));
          /* Stred obálky modelu je v polovici výšky, a tam pri prístrešku nič
             nie je — je to vzduch medzi stĺpmi. Priblíženie do stredu preto
             pri 350 % ukázalo prázdnu dlažbu a konštrukcia ostala mimo záber.
             Tlačidlá aj klávesy preto mieria kúsok nad stred, na rám a strechu,
             teda na to, čo si zákazník prezerá. Ťah myšou ani dva prsty sa
             nemenia — tam si miesto určuje sám. */
          const ZOOM_CIEL = { x: 0, y: -0.32 };
          zoomTools.addEventListener('click',e=>{const b=e.target.closest('[data-zoom-step]');if(!b)return;
            if(b.dataset.zoomStep==='reset'){setZoom(1);}
            else setZoom(zoomTarget*(b.dataset.zoomStep==='in'?1.15:1/1.15), ZOOM_CIEL);
          });
          canvas.addEventListener('wheel',e=>{
            if(!zoomOn)return;
            e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);setZoom(zoomTarget*Math.exp(-Math.max(-100,Math.min(100,delta))*.0016),anchorAt(e.clientX,e.clientY));
          },{passive:false});
          /* Turning the model is part of the product, so it cannot be mouse-only.
             Arrow keys orbit, Home returns to the opening view. */
          const hint = document.createElement('p');
          hint.className = 'sp-stage__hint';
          hint.setAttribute('aria-hidden', 'true');
          hint.textContent = 'Ťahaním otočíte · dvoma prstami priblížite · Shift + ťah posunie detail';
          stageEl.appendChild(hint);
          stageEl.addEventListener('keydown', (e) => {
            if(e.target.closest('button,input,select,textarea'))return;
            if(e.key==='+'||e.key==='='){if(!zoomOn)return;e.preventDefault();setZoom(zoomTarget*1.15, ZOOM_CIEL);return;}
            if(e.key==='-'){if(!zoomOn)return;e.preventDefault();setZoom(zoomTarget/1.15, ZOOM_CIEL);return;}
            stopCamera();
            const step = e.shiftKey ? 0.28 : 0.11;
            let used = true;
            viewTouched = true;
            if (e.key === 'ArrowLeft') view.az -= step;
            else if (e.key === 'ArrowRight') view.az += step;
            else if (e.key === 'ArrowUp') view.el = Math.min(1.45, view.el + step * 0.7);
            else if (e.key === 'ArrowDown') view.el = Math.max(EL_FLOOR(), view.el - step * 0.7);
            else if (e.key === 'Home') { view.az = VIEWS.front.az; view.el = FRONT_EL(); setZoom(1); }
            else used = false;
            if (!used) return;
            e.preventDefault();
            drawStage();
          });
        }
        /* Plynulé dobiehanie otáčania. Za snímok sa prejde časť zvyšnej
           vzdialenosti podľa skutočného času (polčas ~28 ms), takže pohyb je
           rovnako hladký pri 60 aj 120 Hz a za prstom nezaostáva citeľne.
           Kreslí sa najviac raz za snímok (scheduleStage). */
        let orbitCiel = null, orbitRaf = 0, orbitCas = 0;
        orbitZrus = () => { orbitCiel = null; if (orbitRaf) cancelAnimationFrame(orbitRaf); orbitRaf = 0; };
        const orbitKrok = (t) => {
          orbitRaf = 0;
          if (!orbitCiel) return;
          const dt = orbitCas ? Math.min(64, Math.max(1, t - orbitCas)) : 16.7;
          orbitCas = t;
          const k = reducedMotion ? 1 : 1 - Math.pow(0.5, dt / 28);
          const dAz = orbitCiel.az - view.az, dEl = orbitCiel.el - view.el;
          if (Math.abs(dAz) < 0.0004 && Math.abs(dEl) < 0.0004) {
            view.az = orbitCiel.az; view.el = orbitCiel.el;
            orbitCiel = null;
            scheduleStage();
            return;
          }
          view.az += dAz * k; view.el += dEl * k;
          scheduleStage();
          orbitRaf = requestAnimationFrame(orbitKrok);
        };
        if (stageEl) {
          /* Na dotykovej obrazovke otáča model len dotyk na prístrešku;
             okolo neho sa stránka normálne posúva. */
          const naModeli = (cx, cy) => {
            if (!modelBox) return true;
            const r = canvas.getBoundingClientRect();
            const s = Math.min(r.width / modelBox.VW, r.height / modelBox.VH);
            const x = (cx - r.left - (r.width - modelBox.VW * s) / 2) / s;
            const y = (cy - r.top - (r.height - modelBox.VH * s) / 2) / s;
            const m = 0.04 * modelBox.VW;
            return x >= modelBox.x0 - m && x <= modelBox.x1 + m && y >= modelBox.y0 - m && y <= modelBox.y1 + m;
          };
          stageEl.addEventListener('pointerdown', (e) => {
            if (!canvas.contains(e.target)) return;
            if (e.pointerType === 'touch' && !dragging && !naModeli(e.clientX, e.clientY)) return;
            stopCamera();
            orbitPointers.set(e.pointerId,[e.clientX,e.clientY]);
            if(orbitPointers.size===2){setZoomMode(true);const p=[...orbitPointers.values()];pinchDistance=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1]);}
            dragging = true; interacting = true; lastX = e.clientX; lastY = e.clientY;
            orbitCiel = null;
            /* Zachytenie ukazovateľa je pohodlie, nie podmienka: keď prehliadač
               ukazovateľ medzitým uvoľní, ťahanie musí ísť ďalej, nie spadnúť. */
            try { stageEl.setPointerCapture(e.pointerId); } catch (err) {}
          });
          stageEl.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            orbitPointers.set(e.pointerId,[e.clientX,e.clientY]);
            if(orbitPointers.size>1){
              const p=[...orbitPointers.values()],distance=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1]);
              if(pinchDistance>0&&zoomOn)setZoom(manualZoom*distance/pinchDistance,anchorAt((p[0][0]+p[1][0])/2,(p[0][1]+p[1][1])/2),true);
              pinchDistance=distance;return;
            }
            // Drag right, model turns right: the point under the cursor has to
            // follow the cursor, and increasing az moves it right on screen.
            if(e.shiftKey&&zoomOn&&manualZoom>1){
              const r=canvas.getBoundingClientRect(),limit=(manualZoom-1)*.55;
              zoomPan.x=Math.max(-limit,Math.min(limit,zoomPan.x+(e.clientX-lastX)/r.width));
              zoomPan.y=Math.max(-limit,Math.min(limit,zoomPan.y+(e.clientY-lastY)/r.height));
              lastX=e.clientX;lastY=e.clientY;scheduleStage();return;
            }
            viewTouched = true;
            /* Ťah nemení pohľad priamo, ale cieľ, ku ktorému pohľad plynule
               dobieha (orbitKrok). Udalosti myši či prsta neprichádzajú
               v rytme snímok — raz dve na snímok, raz žiadna — a model sa
               potom otáčal po nerovnakých krokoch, čo oko vidí ako sekanie
               (hlásenie majiteľa, 17. 12. 2026). */
            if (!orbitCiel) orbitCiel = { az: view.az, el: view.el };
            orbitCiel.az += (e.clientX - lastX) * 0.006;
            orbitCiel.el = Math.max(EL_FLOOR(), Math.min(1.45, orbitCiel.el + (e.clientY - lastY) * 0.005));
            lastX = e.clientX; lastY = e.clientY;
            if (!orbitRaf) { orbitCas = 0; orbitRaf = requestAnimationFrame(orbitKrok); }
          });
          const stop = (e) => {
            orbitPointers.delete(e.pointerId);pinchDistance=0;
            dragging=orbitPointers.size>0;
            if(dragging){const p=[...orbitPointers.values()][0];lastX=p[0];lastY=p[1];}
            else {
              /* Ukazovateľ je hore, takže teraz sa smie naplánovať ostrý
                 snímok — počas ťahania sa nesmel. */
              interacting = false;
              window.clearTimeout(detailTimer);
              detailTimer = window.setTimeout(() => { motionDetail = false; drawStage(); }, 160);
            }
            try { stageEl.releasePointerCapture(e.pointerId); } catch (err) {}
          };
          stageEl.addEventListener('pointerup', stop);
          stageEl.addEventListener('pointercancel', stop);
          /* Ťah prstom po 3D otáča model a stránku neposúva (touch-action:
             none v CSS). Staršie Safari na iPhone ho nie vždy rešpektuje,
             preto sa posun stránky počas ťahania zruší aj tu. */
          canvas.addEventListener('touchmove', (e) => { if (dragging) e.preventDefault(); }, { passive: false });
          canvas.addEventListener('touchstart', (e) => {
            const t = e.touches[0];
            if (t && e.touches.length === 1 && naModeli(t.clientX, t.clientY)) e.preventDefault();
          }, { passive: false });
        }
        /* Telefón: návrat zo zväčšeného 3D (Späť alebo ťuk na panel pod
           ním) vráti aj pohľad a priblíženie na otvárací záber (pokyn
           majiteľa, 20. 12. 2026). */
        root.addEventListener('sp:pohlad-spat', () => {
          manualZoom = 1; zoomPan.x = 0; zoomPan.y = 0;
          cachedGeometry = null; geometryPamat.clear();
          const v = VIEWS.front;
          scheduleRender();
          animateCamera(v.az, Math.max(EL_FLOOR(), FRONT_EL()));
          cfgRoot.querySelectorAll('[data-sp-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.spView === 'front')));
        });
        cfgRoot.addEventListener('click', (e) => {
          const v = e.target.closest('[data-sp-view]');
          if (!v) return;
          const preset = VIEWS[v.dataset.spView];
          if (!preset) return;
          viewTouched = true;
          animateCamera(preset.az, Math.max(EL_FLOOR(), v.dataset.spView === 'front' ? FRONT_EL() : preset.el));
          cfgRoot.querySelectorAll('[data-sp-view]').forEach((b) => b.setAttribute('aria-pressed', String(b === v)));
        });

        /* Which car stands under it. How many is not a choice - it follows the
           width, one to a 2,5 m bay, so a single carport gets one and the
           widest gets three without anyone having to ask for them. */
        const carPick = cfgRoot.querySelector('[data-sp-carpick]');
        const syncCarPick = () => {
          if (!carPick) return;
          carPick.hidden = !anyCarFits();
          if (state.car && !carFits(state.car)) state.car = null;
          carPick.querySelectorAll('[data-sp-car]').forEach((b) => {
            const key = b.dataset.spCar || null;
            b.disabled = Boolean(key) && !carFits(key);
            b.setAttribute('aria-pressed', String(key === state.car));
          });
        };
        if (carPick) carPick.addEventListener('click', (e) => {
          const b = e.target.closest('[data-sp-car]');
          if (!b) return;
          state.car = b.dataset.spCar || null;
          syncCarPick();
          planujZapisZostavy();
          drawStage();
        });

        if (window.SP_SCENE) {
          sceneLife=window.SP_SCENE.create(cfgRoot,()=>drawStage(),BIO.page||'bio');
          /* Snímok dažďa prekreslí uložené buffery. Konštrukcia sa medzi
             snímkami nemení, tak sa ani nepočíta znova; vracia sa false, keď
             hĺbkový renderer nebeží (SVG záloha, stratený kontext) a modul si
             podľa toho animáciu vypne, namiesto aby staval scénu 60× za
             sekundu na procesore. */
          sceneLife.setFrame((fast) => {
            if (!depthPainter || depthPainter === false || !depthPainter.replay) return false;
            /* Slabšie zariadenie dostane dážď v pohybovom rozlíšení — v tom
               istom, v akom beží otáčanie. Prepína sa raz, nie na každom
               snímku, a po zastavení dažďa sa scéna dokreslí ostro. */
            if (Boolean(fast) !== motionDetail) {
              window.clearTimeout(detailTimer);
              motionDetail = Boolean(fast);
              drawStage();
              return true;
            }
            try { depthPainter.replay(); } catch (e) { return false; }
            return true;
          });
          if(window.SP_TEST) { window.SP_TEST.scene=()=>sceneLife.snapshot();
            window.SP_TEST.sceneWeather=(w)=>sceneLife.setWeather(w); }
        }
        /* --- Zostava v adrese ---------------------------------------------
           Odkaz na zostavu (Zdieľať, Poslať túto zostavu → dopyt) niesol len
           rozmer a farbu. Model, výška, steny, doplnky aj snímače sa po
           otvorení stratili a pri Soltecu sa rozmer orezal na predvolený
           model — odkaz z dopytu tak ukázal niečo iné, než zákazník poslal.
           Celá zostava sa preto zapisuje do parametra `z` (JSON v base64url)
           a pri otvorení sa z neho obnoví. Pri obnove sa každá hodnota overí
           proti tomu, čo táto stránka konfigurátora pozná; neznáma alebo
           poškodená hodnota sa ticho preskočí a ostane predvolená. */
        const ZOSTAVA_VERZIA = 1;
        const kodujZostavu = (data) => btoa(unescape(encodeURIComponent(JSON.stringify(data))))
          .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        /* Staré dopyty prišli s adresou orezanou na 800 znakov (server ju
           skracoval), takže `z` je odseknuté uprostred. Taký odkaz sa
           nezahodí: dekóduje sa, čo prišlo celé, a JSON sa uzavrie za
           poslednou úplnou hodnotou. Chýbajúce voľby ostanú predvolené. */
        const opravJson = (s) => {
          for (let koniec = s.length; koniec > 0; koniec = s.lastIndexOf(',', koniec - 1)) {
            if (koniec < 0) break;
            const cast = s.slice(0, koniec);
            const zasobnik = [];
            let vText = false, esc = false;
            for (const ch of cast) {
              if (vText) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') vText = false; continue; }
              if (ch === '"') vText = true;
              else if (ch === '{') zasobnik.push('}');
              else if (ch === '[') zasobnik.push(']');
              else if (ch === '}' || ch === ']') zasobnik.pop();
            }
            if (vText) continue;
            try { return JSON.parse(cast + zasobnik.reverse().join('')); } catch (e) {}
          }
          throw new Error('zostava');
        };
        const dekodujZostavu = (text) => {
          let b64 = String(text).replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
          try { return JSON.parse(decodeURIComponent(escape(atob(b64 + '==='.slice((b64.length + 3) % 4))))); } catch (e) {}
          b64 = b64.slice(0, b64.length - (b64.length % 4));
          let bajty = atob(b64), s = null;
          for (let i = 0; i < 4 && s === null; i++) {
            try { s = decodeURIComponent(escape(bajty.slice(0, bajty.length - i))); } catch (e) {}
          }
          if (s === null) throw new Error('zostava');
          return opravJson(s);
        };
        const ralFarby = (c) => (c && c.ral) || null;
        /* Koverta mimo svojej palety nič neponúka, ani cez uložený odkaz. */
        const farbaPodlaRal = (ral) => { const c = najdiFarbu(ral); return c && (BIO.colors.includes(c) || (BIO.surcharge && BIO.surcharge.frame)) ? c : null; };
        const zostavaData = () => ({
          v: ZOSTAVA_VERZIA, p: BIO.page || '', m: state.model, pl: state.placement,
          w: state.widthValue, l: state.lengthValue, h: state.height, ld: state.load,
          lt: Math.round(state.louverT * 100) / 100,
          fc: ralFarby(state.frameColor), lc: ralFarby(state.louverColor),
          rf: state.roofFinish, rs: state.roofSkin, ks: state.kvStrecha, s: state.sides, c: state.car, x: state.extras,
          a: state.anchor, b: state.box, ce: state.ceiling, ls: state.ledSet, sn: state.sensors, pk: state.picks,
          nm: state.naMieru, rv: rozmerVybrany ? 1 : 0
        });
        const obnovZostavu = (d) => {
          if (!d || typeof d !== 'object' || d.v !== ZOSTAVA_VERZIA || (d.p && d.p !== (BIO.page || ''))) return false;
          const cislo = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);
          /* Kľúč sa berie len ako vlastná položka zoznamu (napr. model „240/60“),
             nikdy nie niečo zdedené ako „constructor“. */
          const kluc = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 40 ? v : null);
          const ma = (o, k) => Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);
          if (kluc(d.m) && ma(BIO.models, d.m)) state.model = d.m;
          if (kluc(d.pl) && PLACEMENTS.some((pp) => pp.id === d.pl)) state.placement = d.pl;
          const w = cislo(d.w, 1, 100000), l = cislo(d.l, 1, 100000), h = cislo(d.h, 1, 10000);
          if (w) state.widthValue = Math.round(w);
          if (l) state.lengthValue = Math.round(l);
          if (h) state.height = Math.round(h);
          /* Rozmer na mieru (mimo katalógu) — inak by odkaz ukázal katalógový. */
          if (d.nm && typeof d.nm === 'object') {
            const nw = cislo(d.nm.w, 1000, 12000), nl = cislo(d.nm.l, 1000, 15000);
            state.naMieru = (nw !== null || nl !== null) ? { w: nw !== null ? Math.round(nw) : null, l: nl !== null ? Math.round(nl) : null } : null;
          }
          if (d.rv === 1) rozmerVybrany = true;
          const ld = cislo(d.ld, 0, 50); if (ld !== null) state.load = Math.round(ld);
          const lt = cislo(d.lt, 0, 1); if (lt !== null) state.louverT = lt;
          const fc = farbaPodlaRal(d.fc); if (fc) state.frameColor = fc;
          const lc = farbaPodlaRal(d.lc); if (lc) state.louverColor = lc;
          const rf = cislo(d.rf, 0, ROOF_FINISHES.length - 1); if (rf !== null) state.roofFinish = Math.round(rf);
          const rs = cislo(d.rs, 0, ROOF_SKINS.length - 1); if (rs !== null) state.roofSkin = Math.round(rs);
          if (d.ks === 'panel' || d.ks === 'trapez') state.kvStrecha = d.ks;
          if (d.s && typeof d.s === 'object') ['front', 'rear', 'left', 'right'].forEach((k) => {
            const v = d.s[k];
            if (v === 'open' || (kluc(v) && SIDE_OPTS.some((o) => o.id === v))) state.sides[k] = v;
          });
          /* Prístrešok pre auto: do 16. 11. 2026 bola „Zadná“ stena uložená
             pod vnútornou stranou left, dnes je tam vjazd (Predná) a Zadná je
             right. Starý odkaz so stenou vzadu sa preto presunie, aby ostala
             tam, kde ju zákazník videl – vzadu, nie vo vjazde. */
          if (kvStranyStien() && kvStranyStien().indexOf('left') < 0 && kvStranyStien().indexOf('right') > -1
              && state.sides.left !== 'open' && state.sides.right === 'open') {
            state.sides.right = state.sides.left;
            state.sides.left = 'open';
          }
          /* Starší odkaz mohol mať steny zo všetkých štyroch strán
             alebo prednú stenu, ktorú Koverta už neponúka. */
          ['front', 'rear', 'left', 'right'].forEach((k) => { if (!kvStenaSmie(k)) state.sides[k] = 'open'; });
          while (kvSteny().length > kvMaxStien()) {
            state.sides[['right', 'left', 'front', 'rear'].find((k) => state.sides[k] !== 'open')] = 'open';
          }
          if (d.c === null || (kluc(d.c) && ma(CARS, d.c))) state.car = d.c;
          if (d.x && typeof d.x === 'object') {
            const strop = {};
            (BIO.extras || []).forEach((g) => (g.items || []).forEach((it) => { strop[it.id] = it.max || 9; }));
            (BIO.roofOpt || []).forEach((it) => { strop[it.id] = 40; });
            state.extras = {};
            Object.keys(d.x).forEach((id) => {
              if (!Object.prototype.hasOwnProperty.call(strop, id)) return;
              const n = cislo(d.x[id], 0, strop[id]);
              if (n) state.extras[id] = Math.round(n);
            });
          }
          if (['none', 'galv', 'coated', 'inox'].includes(d.a)) state.anchor = d.a;
          if (d.b && typeof d.b === 'object') {
            state.box.on = d.b.on === true;
            const bw = cislo(d.b.w, 0, 50), bd = cislo(d.b.d, 0, 50);
            if (bw !== null) state.box.w = Math.round(bw);
            if (bd !== null) state.box.d = Math.round(bd);
            if (['iso', 'wood', 'l44es', 'l44alu'].includes(d.b.fin)) state.box.fin = d.b.fin;
          }
          if (d.ce === 'none' || ceilingOptions().some((o) => o.key === d.ce)) state.ceiling = d.ce;
          if (d.ls && typeof d.ls === 'object') {
            state.ledSet.on = d.ls.on === true;
            if (['warm', 'neutral', 'rgb'].includes(d.ls.type)) state.ledSet.type = d.ls.type;
            const len = cislo(d.ls.len, 0, 2); if (len !== null) state.ledSet.len = Math.round(len);
            const qty = cislo(d.ls.qty, 1, 12); if (qty !== null) state.ledSet.qty = Math.round(qty);
          }
          if (d.sn && typeof d.sn === 'object') Object.keys(state.sensors).forEach((k) => { state.sensors[k] = d.sn[k] === true; });
          if (d.pk && typeof d.pk === 'object') PICKS.forEach((g) => {
            if (g.opts.some((o) => o.id === d.pk[g.id])) state.picks[g.id] = d.pk[g.id];
          });
          return true;
        };
        let zapisCakac = 0;
        /* Zápis ide cez replaceState (Späť ostáva na predošlej stránke)
           a s odstupom, lebo pri ťahaní posuvníka sa vykresľuje desiatky
           ráz za sekundu a Safari po stovke zápisov za desať sekúnd hlási
           chybu. Kto adresu práve potrebuje (Zdieľať, Poslať), zavolá
           window.kvZapisZostavu() a zápis prebehne hneď. */
        const zapisZostavu = () => {
          window.clearTimeout(zapisCakac);
          zapisCakac = 0;
          let q, z;
          try { q = new URLSearchParams(location.search); z = kodujZostavu(zostavaData()); } catch (e) { return; }
          /* Pri rozmere na mieru nesie rozmer len `z`: w/l by pri otvorení
             nastavil posuvník (index.html, kvRozmerZAdresy) a ten rozmer na
             mieru zruší. */
          const mieru = Boolean(state.naMieru);
          const w = !mieru && Number.isFinite(state.widthValue) ? String(Math.round(state.widthValue)) : null;
          const l = !mieru && Number.isFinite(state.lengthValue) ? String(Math.round(state.lengthValue)) : null;
          if (q.get('z') === z && (mieru ? !q.has('w') && !q.has('l') : (!w || q.get('w') === w) && (!l || q.get('l') === l))) return;
          q.set('z', z);
          if (mieru) { q.delete('w'); q.delete('l'); }
          if (w) q.set('w', w);
          if (l) q.set('l', l);
          try { history.replaceState(history.state, '', location.pathname + '?' + q.toString() + location.hash); } catch (e) {}
        };
        const planujZapisZostavy = () => {
          window.clearTimeout(zapisCakac);
          zapisCakac = window.setTimeout(zapisZostavu, 300);
        };
        try { window.kvZapisZostavu = zapisZostavu; } catch (e) {}
        try {
          const z = new URLSearchParams(location.search).get('z');
          /* Odkaz nesmie obísť limity modelu. */
          if (z && obnovZostavu(dekodujZostavu(z)) !== false) { clampToModel(); oznacRozmer(rozmerVybrany); }
        } catch (e) {}
        buildModels();
        renderAll();
        showStep(1, true);
        root.classList.add('sp-cfg-active');
        /* The SVG can change size without a window resize (full-screen mode,
           scene dock and responsive grid changes). Keep the independent WebGL
           layer locked to that box in all of those paths. */
        if ('ResizeObserver' in window) {
          let observedWidth = canvas.clientWidth, observedHeight = canvas.clientHeight;
          const stageResizeObserver = new ResizeObserver((entries) => {
            const box = entries[0] && entries[0].contentRect;
            if (!box || (Math.abs(box.width - observedWidth) < 0.5 && Math.abs(box.height - observedHeight) < 0.5)) return;
            observedWidth = box.width; observedHeight = box.height;
            requestAnimationFrame(drawStage);
          });
          stageResizeObserver.observe(canvas);
        }
        let resizeTick = false;
        window.addEventListener('resize', () => {
          if (resizeTick) return;
          resizeTick = true;
          requestAnimationFrame(() => { resizeTick = false; drawStage(); });
        }, { passive: true });
      }
      };
      if (cfgRoot) {
        let booted = false;
        const bootOnce = () => {
          if (booted) return;
          booted = true;
          bootConfigurator();
          /* Signál pre vrstvu vzhľadu (kv-ui.js): štart je celý hotový. */
          root.dataset.spBooted = 'true';
        };
        if ('IntersectionObserver' in window) {
          const cfgObserver = new IntersectionObserver((entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            cfgObserver.disconnect();
            bootOnce();
          }, { rootMargin: '600px 0px' });
          cfgObserver.observe(cfgRoot);
        }
        // Fallbacks: the observer is the cheap path, but the configurator must never
        // be left dead if it never fires. Any touch of the block boots it at once,
        // and a scroll check catches the case where it is already on screen.
        ['pointerdown', 'focusin', 'touchstart'].forEach((ev) => {
          cfgRoot.addEventListener(ev, bootOnce, { once: true, passive: true });
        });
        const nearViewport = () => {
          const r = cfgRoot.getBoundingClientRect();
          return r.top < window.innerHeight * 1.5 && r.bottom > -window.innerHeight * 0.5;
        };
        const scrollCheck = () => {
          if (booted) { window.removeEventListener('scroll', scrollCheck); return; }
          if (nearViewport()) { window.removeEventListener('scroll', scrollCheck); bootOnce(); }
        };
        window.addEventListener('scroll', scrollCheck, { passive: true });
        window.setTimeout(scrollCheck, 800);
      }

      let ticking = false;
      const updateScroll = () => {
        ticking = false;
        setStickyTop();
        // Redundant reveal trigger: if IntersectionObserver never delivers, scrolling
        // still brings each block in at the right moment instead of leaving it blank.
        revealItems.forEach((item) => {
          if (item.classList.contains('is-visible')) return;
          if (item.getBoundingClientRect().top < window.innerHeight * .94) item.classList.add('is-visible');
        });
        if (isCarport) updateCarportNav();
        // Segmented progress: each rail item fills across its own width while its
        // section is being read, then hands over to the next one.
        if (navLinks && navLinks.length) {
          const line = (headerHeight || 0) + 90;
          navLinks.forEach((link) => {
            const target = document.getElementById(link.dataset.spNav);
            if (!target) { link.style.setProperty('--sp-seg', '0%'); return; }
            const box = target.getBoundingClientRect();
            const passed = line - box.top;
            const ratio = Math.max(0, Math.min(1, passed / Math.max(1, box.height)));
            link.style.setProperty('--sp-seg', (ratio * 100).toFixed(1) + '%');
          });
        }
        if (!reducedMotion) (parallaxItems || root.querySelectorAll('[data-sp-parallax]')).forEach((item) => {
          const itemRect = item.getBoundingClientRect();
          const centerOffset = (itemRect.top + itemRect.height / 2 - window.innerHeight / 2) / window.innerHeight;
          item.style.setProperty('--sp-parallax', `${Math.max(-16, Math.min(16, centerOffset * -16))}px`);
        });
      };
      const requestUpdate = () => { if (ticking) return; ticking = true; requestAnimationFrame(updateScroll); };
      window.addEventListener('scroll', requestUpdate, { passive: true });
      window.addEventListener('resize', () => { measureHeader(); headerShown = null; requestUpdate(); }, { passive: true });
      updateScroll();
    })();
