const EVENTS = window.B4L_EVENTS || [];
const DAYS = ['Středa 1. 7.', 'Čtvrtek 2. 7.', 'Pátek 3. 7.', 'Sobota 4. 7.'];
const STORAGE_KEY = 'b4l-planner-v1';
const PIXELS_PER_MINUTE = 2;
const MIN_EVENT_HEIGHT = 88;
const STAGE_ACCENTS = [
  '#0f6a5d',
  '#d75643',
  '#2d5fa3',
  '#d69a1d',
  '#7b4fab',
  '#1c7f91',
  '#b04475',
  '#51613e',
];

const viewTabs = document.getElementById('viewTabs');
const lineupView = document.getElementById('lineupView');
const planView = document.getElementById('planView');
const dayTabs = document.getElementById('dayTabs');
const planDayTabs = document.getElementById('planDayTabs');
const searchInput = document.getElementById('searchInput');
const stageFilter = document.getElementById('stageFilter');
const lineupCount = document.getElementById('lineupCount');
const timetableGrid = document.getElementById('timetableGrid');
const stageScrollControl = document.getElementById('stageScrollControl');
const stageScrollRange = document.getElementById('stageScrollRange');
const resultsList = document.getElementById('resultsList');
const scheduleList = document.getElementById('scheduleList');
const savedCount = document.getElementById('savedCount');
const planDayTitle = document.getElementById('planDayTitle');
const planDaySummary = document.getElementById('planDaySummary');
const clearDayButton = document.getElementById('clearDayButton');
const decoder = document.createElement('textarea');

let selectedDay = DAYS[0];
let activeView = 'lineup';
let savedIds = [];

loadState();
renderViewTabs();
renderDayTabs();
renderPlanDayTabs();
renderStageFilter();
renderAll();

viewTabs.addEventListener('click', (event) => {
  const button = event.target.closest('[data-view]');

  if (!button) {
    return;
  }

  activeView = button.dataset.view;
  saveState();
  renderViewTabs();
});

searchInput.addEventListener('input', renderLineupViews);
stageFilter.addEventListener('change', renderLineupViews);
stageScrollRange.addEventListener('input', () => {
  const scroll = timetableGrid.querySelector('.timetable-scroll');

  if (scroll) {
    scroll.scrollLeft = Number(stageScrollRange.value);
  }
});
window.addEventListener('resize', updateStageSlider);

clearDayButton.addEventListener('click', () => {
  savedIds = savedIds.filter((id) => getEventById(id)?.day !== selectedDay);
  saveState();
  renderAll();
});

function loadState() {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  savedIds = saved.savedIds || [];
  selectedDay = saved.selectedDay || DAYS[0];
  activeView = saved.activeView || 'lineup';
}

function saveState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      savedIds,
      selectedDay,
      activeView,
    }),
  );
}

function renderAll() {
  renderViewTabs();
  renderDayTabs();
  renderPlanDayTabs();
  renderLineupViews();
  renderSchedule();
  savedCount.textContent = `${getSavedEvents().length} ulozeno`;
}

function renderLineupViews() {
  renderTimetable();
  renderResults();
}

function renderViewTabs() {
  const isPlan = activeView === 'plan';

  lineupView.hidden = isPlan;
  planView.hidden = !isPlan;

  viewTabs.querySelectorAll('[data-view]').forEach((button) => {
    const isActive = button.dataset.view === activeView;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });
}

function renderDayTabs() {
  renderDayButtons(dayTabs, 'day-tab');
}

function renderPlanDayTabs() {
  renderDayButtons(planDayTabs, 'plan-day-tab');
}

function renderDayButtons(container, className) {
  container.innerHTML = '';

  DAYS.forEach((day) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = day === selectedDay ? `${className} active` : className;
    button.textContent = day;
    button.setAttribute('aria-pressed', String(day === selectedDay));
    button.addEventListener('click', () => {
      selectedDay = day;
      saveState();
      renderAll();
    });
    container.appendChild(button);
  });
}

function renderStageFilter() {
  stageFilter.innerHTML = '<option value="">Vsechny stage</option>';

  uniqueStages(EVENTS).forEach((stage) => {
    const option = document.createElement('option');
    option.value = stage;
    option.textContent = displayText(stage);
    stageFilter.appendChild(option);
  });
}

function renderTimetable() {
  const dayEvents = getDayEvents(selectedDay);
  const filtered = getFilteredEvents();
  const query = normalize(searchInput.value);
  const selectedConflictIds = findConflictIds(getSavedEvents().filter((event) => event.day === selectedDay));

  lineupCount.textContent = `${filtered.length} / ${dayEvents.length} setu`;
  timetableGrid.innerHTML = '';

  if (filtered.length === 0) {
    timetableGrid.innerHTML = '<p class="empty-state">Pro tento filtr tu nic neni.</p>';
    updateStageSlider();
    return;
  }

  const stages = getStageOrder(selectedDay).filter((stage) => {
    const matchesStage = !stageFilter.value || stage === stageFilter.value;
    const shouldPruneEmptyStages = Boolean(query);
    const hasVisibleEvents =
      !shouldPruneEmptyStages || filtered.some((event) => event.stage === stage);

    return matchesStage && hasVisibleEvents;
  });
  const range = getDayRange(dayEvents);
  const timelineHeight = Math.ceil((range.end - range.start) * PIXELS_PER_MINUTE);

  const scroll = document.createElement('div');
  scroll.className = 'timetable-scroll';
  scroll.style.setProperty('--timeline-height', `${timelineHeight}px`);

  const rail = document.createElement('aside');
  rail.className = 'time-rail';
  rail.innerHTML = '<div class="time-rail-head" aria-hidden="true"></div>';
  getTimeMarkers(range).forEach((markerData) => {
    const marker = document.createElement('span');
    marker.className = markerData.major ? 'time-tick major' : 'time-tick minor';
    marker.style.top = `${minuteOffset(markerData.minutes, range.start)}px`;
    marker.textContent = markerData.major ? formatMinutes(markerData.minutes) : '';
    rail.appendChild(marker);
  });

  const stageGrid = document.createElement('div');
  stageGrid.className = 'stage-grid';
  stageGrid.style.gridTemplateColumns = `repeat(${stages.length}, var(--stage-track-size))`;

  stages.forEach((stage, index) => {
    const stageEvents = filtered.filter((event) => event.stage === stage).sort(sortByTime);
    const column = document.createElement('section');
    column.className = 'stage-column';
    column.style.setProperty('--accent', STAGE_ACCENTS[index % STAGE_ACCENTS.length]);

    const heading = document.createElement('div');
    const headingParts = stageTitleParts(stage);
    heading.className = 'stage-heading';
    heading.setAttribute('aria-label', `${displayText(stage)}, ${stageEvents.length} setu`);
    heading.innerHTML = `
      <strong title="${escapeHtml(displayText(stage))}">${escapeHtml(headingParts.title)}</strong>
      ${headingParts.subtitle ? `<span>${escapeHtml(headingParts.subtitle)}</span>` : ''}
    `;

    const track = document.createElement('div');
    track.className = 'stage-track';
    track.style.height = `${timelineHeight}px`;

    getHourTicks(range).forEach((tick) => {
      const line = document.createElement('span');
      line.className = 'hour-line';
      line.style.top = `${minuteOffset(tick, range.start)}px`;
      track.appendChild(line);
    });

    stageEvents.forEach((event) => {
      track.appendChild(createTimelineEvent(event, range.start, selectedConflictIds.has(event.id)));
    });

    column.append(heading, track);
    stageGrid.appendChild(column);
  });

  scroll.append(rail, stageGrid);
  timetableGrid.appendChild(scroll);
  connectStageSlider(scroll);
}

function renderResults() {
  const filtered = getFilteredEvents().sort(sortByTime);
  resultsList.innerHTML = '';

  if (filtered.length === 0) {
    resultsList.innerHTML = '<p class="empty-state">Nic jsem pro tento filtr nenasel.</p>';
    return;
  }

  filtered.forEach((event) => {
    resultsList.appendChild(createListEvent(event, savedIds.includes(event.id)));
  });
}

function connectStageSlider(scroll) {
  const sync = () => {
    stageScrollRange.value = String(Math.round(scroll.scrollLeft));
  };

  scroll.addEventListener('scroll', sync, { passive: true });
  updateStageSlider();
}

function updateStageSlider() {
  const scroll = timetableGrid.querySelector('.timetable-scroll');

  if (!scroll) {
    stageScrollRange.value = '0';
    stageScrollRange.max = '0';
    stageScrollControl.hidden = true;
    return;
  }

  const maxScroll = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
  stageScrollRange.max = String(Math.round(maxScroll));
  stageScrollRange.value = String(Math.min(Math.round(scroll.scrollLeft), Math.round(maxScroll)));
  stageScrollControl.hidden = maxScroll === 0;
}

function renderSchedule() {
  const planned = getSavedEvents()
    .filter((event) => event.day === selectedDay)
    .sort(sortByTime);

  const conflictIds = findConflictIds(planned);
  renderPlanDaySummary(planned, conflictIds);

  scheduleList.innerHTML = '';

  if (planned.length === 0) {
    scheduleList.innerHTML =
      '<p class="empty-state">Vyber set v harmonogramu nebo v seznamu. Plan se ulozi hned v prohlizeci.</p>';
    return;
  }

  renderScheduleGroups(planned, conflictIds);
}

function renderPlanDaySummary(planned) {
  planDayTitle.textContent = selectedDay;
  planDaySummary.textContent =
    planned.length === 0
      ? 'Zatim bez vybranych setu.'
      : `${planned.length} ${planned.length === 1 ? 'polozka' : 'polozek'}`;
}

function renderScheduleGroups(planned, conflictIds) {
  const groups = groupOverlappingEvents(planned);

  groups.forEach((group) => {
    const hasConflict = group.some((event) => conflictIds.has(event.id));

    if (group.length === 1 || !hasConflict) {
      const [event] = group;
      scheduleList.appendChild(createListEvent(event, true, conflictIds.has(event.id)));
      return;
    }

    const cluster = document.createElement('div');
    cluster.className = 'schedule-cluster';

    group.forEach((event) => {
      cluster.appendChild(createListEvent(event, true, true));
    });

    scheduleList.appendChild(cluster);
  });
}

function groupOverlappingEvents(events) {
  const groups = [];
  let currentGroup = [];
  let currentEnd = -Infinity;

  events.forEach((event) => {
    if (currentGroup.length === 0 || event.startMin < currentEnd) {
      currentGroup.push(event);
      currentEnd = Math.max(currentEnd, event.endMin);
      return;
    }

    groups.push(currentGroup);
    currentGroup = [event];
    currentEnd = event.endMin;
  });

  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }

  return groups;
}


function createTimelineEvent(event, rangeStart, isConflict = false) {
  const isSaved = savedIds.includes(event.id);
  const block = document.createElement('button');
  const top = minuteOffset(event.startMin, rangeStart);
  const height = Math.max((event.endMin - event.startMin) * PIXELS_PER_MINUTE - 4, MIN_EVENT_HEIGHT);

  block.type = 'button';
  block.className = [
    'timeline-event',
    event.image ? 'has-image' : '',
    isSaved ? 'saved' : '',
    isSaved && isConflict ? 'conflict' : '',
  ]
    .filter(Boolean)
    .join(' ');
  block.style.top = `${top}px`;
  block.style.height = `${height}px`;
  if (event.image) {
    block.style.setProperty('--event-image', `url("${String(event.image).replaceAll('"', '%22')}")`);
  }
  block.title = `${displayText(event.artist)} | ${event.start}-${event.end} | ${displayText(event.stage)}`;
  block.setAttribute('aria-pressed', String(isSaved));
  block.innerHTML = `
    <strong>${escapeHtml(displayText(event.artist))}</strong>
    <span class="timeline-time">${event.start}-${event.end}</span>
    <span class="timeline-action">${isSaved && isConflict ? 'kolize' : isSaved ? 'ulozeno' : 'pridat'}</span>
  `;
  block.addEventListener('click', () => toggleEvent(event));

  return block;
}

function createListEvent(event, isSaved, isConflict = false) {
  const row = document.createElement('article');
  row.className = ['event-row', isSaved ? 'saved' : '', isConflict ? 'conflict' : '']
    .filter(Boolean)
    .join(' ');

  const button = document.createElement('button');
  button.type = 'button';
  button.className = isSaved ? 'mini-button remove' : 'mini-button';
  button.textContent = isSaved ? 'Odebrat' : 'Pridat';
  button.addEventListener('click', () => toggleEvent(event));

  row.innerHTML = `
    <div class="event-time">${event.start}<span>${event.end}</span></div>
    <div class="event-copy">
      <p class="event-title">${escapeHtml(displayText(event.artist))}</p>
      <p class="event-meta">${escapeHtml(displayText(event.stage))}</p>
    </div>
  `;

  row.appendChild(button);
  return row;
}

function toggleEvent(event) {
  if (savedIds.includes(event.id)) {
    savedIds = savedIds.filter((id) => id !== event.id);
  } else {
    savedIds.push(event.id);
  }

  saveState();
  renderAll();
}

function getFilteredEvents() {
  const query = normalize(searchInput.value);
  const stage = stageFilter.value;

  return getDayEvents(selectedDay)
    .filter((event) => {
      const matchesStage = !stage || event.stage === stage;
      const matchesSearch =
        !query ||
        normalize(event.artist).includes(query) ||
        normalize(event.stage).includes(query);

      return matchesStage && matchesSearch;
    })
    .sort(sortByTime);
}

function getDayEvents(day) {
  return EVENTS.filter((event) => event.day === day).sort(sortByTime);
}

function getStageOrder(day) {
  return uniqueStages(EVENTS.filter((event) => event.day === day));
}

function getSavedEvents() {
  return savedIds.map(getEventById).filter(Boolean);
}

function getEventById(id) {
  return EVENTS.find((event) => event.id === id);
}

function findConflictIds(events) {
  const ids = new Set();

  for (let i = 0; i < events.length; i += 1) {
    for (let j = i + 1; j < events.length; j += 1) {
      const first = events[i];
      const second = events[j];
      const overlaps = first.startMin < second.endMin && second.startMin < first.endMin;

      if (overlaps) {
        ids.add(first.id);
        ids.add(second.id);
      }
    }
  }

  return ids;
}

function uniqueStages(events) {
  const seen = new Set();

  return events
    .map((event) => event.stage)
    .filter((stage) => {
      if (seen.has(stage)) {
        return false;
      }

      seen.add(stage);
      return true;
    });
}

function getDayRange(events) {
  const min = Math.min(...events.map((event) => event.startMin));
  const max = Math.max(...events.map((event) => event.endMin));

  return {
    start: Math.floor(min / 60) * 60,
    end: Math.ceil(max / 60) * 60,
  };
}

function getHourTicks(range) {
  const ticks = [];

  for (let tick = range.start; tick <= range.end; tick += 60) {
    ticks.push(tick);
  }

  return ticks;
}

function getTimeMarkers(range) {
  const markers = [];

  for (let tick = range.start; tick <= range.end; tick += 15) {
    markers.push({
      minutes: tick,
      major: tick % 60 === 0,
    });
  }

  return markers;
}

function minuteOffset(minutes, rangeStart) {
  return Math.round((minutes - rangeStart) * PIXELS_PER_MINUTE);
}

function stageTitleParts(stage) {
  const value = displayText(stage);
  const [title, sponsor] = value.split(' by ');

  if (sponsor) {
    return {
      title: title.replace('HARMONY HOUSE SQUARE', 'HARMONY HOUSE SQUARE'),
      subtitle: `by ${sponsor}`,
    };
  }

  if (value === 'LOVE by ČSOB') {
    return {
      title: 'LOVE',
      subtitle: 'by ČSOB',
    };
  }

  return {
    title: value
      .replace('BRICKHOUSE AFTERPARTY ', 'BRICKHOUSE ')
      .replace('FABRIC AFTERPARTY ', 'FABRIC '),
    subtitle: '',
  };
}

function sortByTime(a, b) {
  return a.startMin - b.startMin || a.artist.localeCompare(b.artist, 'cs');
}

function timeToMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  let result = hours * 60 + minutes;

  if (hours < 12) {
    result += 24 * 60;
  }

  return result;
}

function normalize(value) {
  return displayText(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function formatMinutes(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function displayText(value) {
  decoder.innerHTML = String(value);
  return decoder.value;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
