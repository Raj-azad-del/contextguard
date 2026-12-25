const main = document.querySelector('#main');
const params = new URLSearchParams(location.search);
const page = location.pathname.replace(/\/$/, '') || '/';
const html = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const link = value => {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''; }
  catch { return ''; }
};
const primary = (label, href = '/analyze') => `<a class="primary" href="${href}">${label} <span aria-hidden="true">→</span></a>`;
const intro = (title, description = '', eyebrow = '') => `<div class="intro">${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ''}<h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</div>`;
const card = (title, body, attrs = '') => `<section class="card pad" ${attrs}><h3>${title}</h3>${body}</section>`;
const render = content => main.innerHTML = `<div class="page wrap">${content}</div>`;
const button = (label, id, css = '') => `<button type="button" id="${id}" class="${css}">${label}</button>`;
const theme = document.querySelector('#theme');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  theme.textContent = dark ? '☼' : '☾';
  theme.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
}
setTheme(localStorage.getItem('contextguard-theme') === 'dark');
theme.onclick = () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  setTheme(dark);
  localStorage.setItem('contextguard-theme', dark ? 'dark' : 'light');
};
document.querySelector('#menu').onclick = event => event.currentTarget.setAttribute('aria-expanded', document.querySelector('#navigation').classList.toggle('open'));
document.querySelectorAll('header nav a, footer nav a').forEach(anchor => {
  if (anchor.pathname === page) anchor.setAttribute('aria-current', 'page');
});

const examples = [
  ['Preserved','Context Preserved','✓','Meaning and qualifications are retained.','The pilot library service will run on Saturdays in June.','The library pilot will operate on June Saturdays.','The schedule and pilot status remain the same after rephrasing.','Saturdays in June','June Saturdays'],
  ['Omitted','Context Omitted','−','A condition or limitation is left out.','Entry is free for students with a campus ID.','Entry is free for students.','The post leaves out the requirement to show a campus ID.','with a campus ID'],
  ['Exaggerated','Context Exaggerated','↗','The claim is stronger than the source.','The survey found that walking to class was associated with better sleep.','Walking to class was proven to improve sleep.','“Associated with” describes a relationship. “Proven to improve” introduces a causal conclusion.','associated with','proven to improve'],
  ['Contradicted','Context Contradicted','×','The claim reverses the source meaning.','The committee voted to keep the park open.','The committee voted to close the park.','The claim reports the opposite decision.','keep the park open','close the park'],
  ['Numerical Distortion','Numerical Distortion','=','A number, unit, or scale is altered.','The pilot cut average water use by 8%.','The pilot cut average water use by 80%.','The percentage changes from 8% to 80%, a tenfold increase.','8%','80%'],
];
function highlight(text, fragment) {
  if (!fragment) return html(text);
  const offset = text.indexOf(fragment);
  if (offset < 0 || text.indexOf(fragment, offset + fragment.length) >= 0) return html(text);
  return html(text.slice(0, offset)) + `<mark>${html(fragment)}</mark>` + html(text.slice(offset + fragment.length));
}
function examplePanel(home = false) {
  return `<div class="choices" id="examples"><div class="stack" aria-label="Distortion categories">${examples.map((item, index) => `<button type="button" data-example="${index}"><span>${item[2]}　${item[1]}${home ? `<br><small>${item[3]}</small>` : ''}</span>→</button>`).join('')}</div><div class="card pad" id="example-detail"></div></div>`;
}
function bindExamples(home) {
  const items = [...main.querySelectorAll('[data-example]')];
  function select(index) {
    const [, title,, description, source, claim, change, sourceFragment, claimFragment] = examples[index];
    items.forEach((item, i) => { item.classList.toggle('on', i === index); item.setAttribute('aria-pressed', i === index); });
    document.querySelector('#example-detail').innerHTML = `<div class="eyebrow">Illustrative educational example</div><h2>${title}</h2><p>${description}</p><div class="pair listing"><div class="soft"><strong class="accent">Original statement</strong><div>${highlight(source, sourceFragment)}</div></div><div class="soft"><strong class="accent">Submitted claim</strong><div>${highlight(claim, claimFragment)}</div></div></div><div class="notice listing"><strong>What changed</strong><p>${change}</p></div>${home ? '' : `<div class="listing">${primary('Open example in analyzer', '/analyze?example=' + index)}</div>`}`;
  }
  items.forEach((item, index) => item.onclick = () => select(index));
  select(home ? 2 : 0);
}
const pipeline = [
  ['Extract the claim','Read text from the input and prepare it for analysis. Identify factual claims, key entities, and quantities.'],
  ['Locate the context','Find source passages that speak to the claim.'],
  ['Compare the wording','Check changes in meaning, scope, and quantities.'],
  ['Explain the finding','Connect each finding to its evidence.']
];
function homePage() {
  main.innerHTML = `<section class="hero"><div class="wrap pair"><div><div class="eyebrow">— Source context verification</div><h1>See the context behind <span>the claim.</span></h1><p class="lead">ContextGuard compares digital claims with their source material to explain what stayed faithful, what changed, and what the evidence can tell us.</p><div class="row listing">${primary('Analyze claim')}<a class="button" href="#examples">Explore examples ↓</a></div></div><div class="card stack"><div class="row between"><strong>◈ Claim comparison</strong><small>Illustrative example</small></div><div class="soft"><small>Original wording</small><div>Walking to class was <mark>associated with</mark> better sleep.</div></div><div class="soft"><small>Shared claim</small><div>Walking to class was <mark>proven to improve</mark> sleep.</div></div><details><summary>See what changed</summary><p>${examples[2][6]}</p></details></div></div></section>
  <div class="band"><div class="wrap tiles"><strong>Supported input formats</strong>${['Plain text','Headline','URL','Screenshot'].map((name,i) => `<div><strong>${name}</strong><p>${['A post, quote, or excerpt.','The title that caught your eye.','A link to the page you saw.','An image of text, a post, or a headline.'][i]}</p></div>`).join('')}</div></div>
  <section class="section"><div class="wrap"><div class="eyebrow">Context collapse</div><h2>Small edits can change a story.</h2><p class="intro">Context collapse happens when content is removed from the conditions, qualifications, or evidence that gave it meaning.</p>${examplePanel(true)}</div></section>
  <section class="section"><div class="wrap"><div class="eyebrow">Verification pipeline</div><h2>From claim to explanation.</h2><p>Follow the analysis pipeline and see what each step contributes.</p><div class="tiles listing">${pipeline.map(([name],index) => button(name, 'pipeline-' + index)).join('')}</div><div class="notice listing" id="pipeline-detail"></div></div></section>
  <section class="section"><div class="wrap"><div class="eyebrow">Result design</div><h2>See the reasoning behind the finding.</h2><div class="tiles listing">${[['Trace the evidence','See the relevant passages and where they came from.'],['Understand what changed','Inspect the wording, conditions, and numbers behind each explanation.'],['Recognize uncertainty','See when evidence is limited or sources disagree.']].map(([t,p]) => card(t,`<p>${p}</p>`)).join('')}</div></div></section>
  <section class="section"><div class="wrap pair"><div><div class="eyebrow">Applications</div><h2>Bring the source back into view.</h2></div><div class="pair"><div><strong>Journalism</strong><p>Trace a reported quote to its original wording.</p></div><div><strong>Research</strong><p>Study how findings change as they circulate.</p></div><div><strong>Education</strong><p>Teach source comparison and media literacy.</p></div><div><strong>Everyday reading</strong><p>Check a screenshot or headline before sharing it.</p></div></div></div></section>
  <div class="wrap page"><div class="card pad row between"><h2>Have a claim in mind?</h2>${primary('Go to claim analyzer')}</div></div>`;
  bindExamples(true);
  function step(index) {
    pipeline.forEach((_, i) => document.querySelector('#pipeline-' + i).classList.toggle('on', i === index));
    document.querySelector('#pipeline-detail').innerHTML = `<strong>${pipeline[index][0]}</strong><p>${pipeline[index][1]}</p>`;
  }
  pipeline.forEach((_, i) => document.querySelector('#pipeline-' + i).onclick = () => step(i));
  step(0);
}
const formats = ['Plain text', 'News headline', 'URL', 'Screenshot or image'];
const glyphs = ['▤', '▧', '↗', '▣'];
const fields = [
  ['Text to analyze','Enter a claim, social post, or excerpt. Keep any qualifiers that appeared with it.','Paste or type a claim here...'],
  ['Headline to analyze','Enter the headline as published, including names or numbers it contains.','Enter a headline...'],
  ['Content URL to analyze','Paste the address of the article or post. The analysis service extracts its headline.','https://...'],
  ['Screenshot or image to analyze','Choose an image with readable text. The analysis service uses OCR to extract its wording.','']
];
let currentResult, submission, resultState = 'empty';
let request;
let draft = { mode: 0, values: ['', '', ''], manual: false, passage: '', sourceUrl: '', file: null, preview: '', ocr: '', ocrClaim: '' };
const states = {
  empty: ['No analysis submitted','Start with a claim, headline, URL, or screenshot to see how it compares with its source.','▤'],
  loading: ['Loading analysis','The analysis result is being requested.','◌'],
  queued: ['Analysis queued','The analysis service has accepted the request and will begin processing when ready.','◷'],
  processing: ['Analysis in progress','The analysis service is reviewing the submitted content.','◌'],
  failed: ['Analysis failed','The analysis service could not complete this request. Return to the analyzer to review your input.','!'],
  cancelled: ['Analysis cancelled','This request was cancelled before a result was available.','×'],
  unavailable: ['Analysis service unavailable','Opening a saved analysis requires a connection to the analysis service.','!'],
  invalid: ['Invalid or incomplete result','The returned data is missing the claim information needed to show this analysis.','!'],
  missing: ['Analysis not found','The requested result could not be found. Check the link or return to the analyzer.','⌕']
};
async function api(path, payload, signal) {
  const response = await fetch(path, payload === undefined ? {signal} : {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload), signal});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The analysis service could not complete this request.');
  return data;
}
function navigate(path) {
  history.pushState({}, '', path);
  draw();
  window.scrollTo(0, 0);
  main.focus({preventScroll:true});
}
function analyzerPage() {
  const [label, help, placeholder] = fields[draft.mode];
  const image = draft.mode === 3;
  const text = draft.values[draft.mode] || '';
  render(`${intro('Analyze a claim','Enter the wording you saw, or share a link or screenshot. Add the original source if you have it.')}
  <div class="split"><form class="card" id="analyzer" novalidate>
    <div class="tabs" aria-label="Input format">${formats.map((name,i) => `<button type="button" aria-pressed="${i===draft.mode}" class="${i===draft.mode?'on':''}" data-mode="${i}"><span aria-hidden="true">${glyphs[i]}</span>${name}</button>`).join('')}</div>
    <div class="pad"><label for="${image?'upload':'claim-text'}">${label}</label><p>${help}</p>
    ${image ? `<input hidden type="file" id="upload" accept="image/png,image/jpeg,image/webp"><div class="soft drop" id="drop">${draft.file ? `<img src="${html(draft.preview)}" alt="Selected image preview"><div class="row" style="justify-content:center"><strong>${html(draft.file.name)}</strong><small>${(draft.file.size/1024).toFixed(1)} KB</small></div><div class="row listing" style="justify-content:center">${button('Replace image','browse')}${button('Remove image','remove')}</div>` : `<h3>Drop an image here</h3><p class="tip">PNG, JPEG, or WebP · Up to 4 MB</p>${button('Browse files','browse')}`}</div>
    ${draft.ocr ? `<div class="listing"><label for="ocr-claim">Review extracted claim</label><p>Confirm or edit the wording before analysis.</p><textarea id="ocr-claim" maxlength="4000">${html(draft.ocrClaim)}</textarea><details><summary>Text extracted from image</summary><p>${html(draft.ocr)}</p></details></div>` : ''}` :
    `<div class="${draft.mode===2?'row':''}">${draft.mode===0 ? `<textarea id="claim-text" maxlength="4000" placeholder="${placeholder}">${html(text)}</textarea>` : `<input style="flex:1" id="claim-text" maxlength="4000" type="${draft.mode===2?'url':'text'}" value="${html(text)}" placeholder="${placeholder}">`}${draft.mode===2?button('× Clear','clear'):''}</div>
    ${draft.mode!==2 ? `<div class="row between" style="margin-top:8px"><div class="row">${draft.mode===0?button('▢ Paste','paste'):''}${button('× Clear','clear')}</div><small id="count">${text.length.toLocaleString()} / 4,000 characters</small></div>` : ''}`}
    <p class="error" id="input-error" role="alert"></p>
    ${draft.mode<2?`<div class="listing">${button('♧ Use an educational example','use-example','soft')}</div>`:''}
    <div class="source"><h3>Original source <small>Optional</small></h3><p class="tip">Choose how to find material to compare with your claim.</p><div class="pair"><label class="option"><input type="radio" name="source" value="auto" ${draft.manual?'':'checked'}> ⌕ Find sources automatically<small>Uses the retrieval service when one is connected.</small></label><label class="option"><input type="radio" name="source" value="manual" ${draft.manual?'checked':''}> ↗ Provide a source URL or passage<small>Compare the claim with a source you already have.</small></label></div>
    ${draft.manual?`<div class="manual"><label for="passage">Source passage</label><textarea id="passage" maxlength="6000">${html(draft.passage)}</textarea><label for="source-url">Original source URL</label><p>Enter the source of the original wording, or leave this blank when pasting a passage.</p><input id="source-url" type="url" placeholder="https://..." value="${html(draft.sourceUrl)}"></div>`:''}</div></div>
    <div class="pad divider"><div class="row"><button class="primary" id="submit">Analyze claim →</button>${button('↶ Reset form','reset')}</div><p class="listing" id="service-message" role="status">Live verification requires a connection to the analysis service.</p><div class="row" style="margin-top:10px">${button('Check connection','connection')}<p id="connection-status" role="status"></p></div></div>
  </form><aside class="card side"><div><h3>Before you analyze</h3><p>Keep dates, figures, and qualifiers exactly as they appear so the wording can be compared in context.</p></div><details><summary>ⓘ What counts as an original source?</summary><p>The original report, transcript, article, or announcement that contains the wording and its context.</p></details><div><h4>♧ Draft privacy</h4><p>Drafts stay in this page during your visit. Crop private details out of screenshots before submitting them for analysis.</p></div><a class="accent" href="/categories">Explore educational examples　→</a></aside></div>`);
  const get = id => document.getElementById(id);
  const error = (message, field = get('claim-text')) => {
    get('input-error').textContent = message;
    field?.setAttribute('aria-invalid','true');
    field?.focus();
  };
  const bind = (id, action) => { if (get(id)) get(id).onclick = action; };
  function change(field) {
    draft.values[draft.mode] = field.value;
    if (get('count')) get('count').textContent = field.value.length.toLocaleString() + ' / 4,000 characters';
    get('clear').disabled = !field.value;
    get('input-error').textContent = '';
    field.removeAttribute('aria-invalid');
  }
  if (!image) { get('claim-text').oninput = event => change(event.target); get('clear').disabled = !text; }
  bind('clear', () => { const field = get('claim-text'); field.value = ''; change(field); field.focus(); });
  bind('paste', async () => { try { const field = get('claim-text'); const clipboard = await navigator.clipboard.readText(); if (!field.isConnected) return; field.value = clipboard.slice(0,4000); change(field); field.focus(); } catch { error('Use Ctrl+V to paste your claim.'); } });
  bind('use-example', () => {
    if (draft.mode === 1) draft.values[1] = 'City council publishes a new bus schedule.';
    else { draft.values[0] = 'The trial found an 8% reduction.'; draft.manual = true; draft.passage = 'The 8% reduction was observed only on weekdays during the trial.'; draft.sourceUrl = ''; }
    analyzerPage(); get('claim-text').focus();
  });
  const removeImage = () => {
    if (draft.preview) URL.revokeObjectURL(draft.preview);
    Object.assign(draft,{file:null,preview:'',ocr:'',ocrClaim:''});
  };
  bind('reset', () => { request?.abort(); removeImage(); Object.assign(draft,{mode:0,values:['','',''],manual:false,passage:'',sourceUrl:''}); analyzerPage(); });
  main.querySelectorAll('[data-mode]').forEach(element => element.onclick = () => { request?.abort(); draft.mode = Number(element.dataset.mode); analyzerPage(); main.querySelector('[data-mode="' + draft.mode + '"]').focus(); });
  main.querySelectorAll('[name=source]').forEach(element => element.onchange = () => { draft.manual = element.value === 'manual'; analyzerPage(); main.querySelector('[name=source]:checked').focus(); });
  if (get('passage')) get('passage').oninput = event => draft.passage = event.target.value;
  if (get('source-url')) get('source-url').oninput = event => draft.sourceUrl = event.target.value;
  if (get('ocr-claim')) get('ocr-claim').oninput = event => draft.ocrClaim = event.target.value;
  bind('connection', async () => {
    const status = get('connection-status');
    status.textContent = 'Checking connection…';
    try {
      const health = await api('/api/health');
      status.textContent = health.live_search === 'disabled'
        ? 'The analysis service is connected. Paste a source passage to compare claims while live search is unavailable.'
        : 'The analysis service responded to the connection check.';
    } catch {
      status.textContent = 'The analysis service did not respond.';
    }
  });
  if (image) {
    const select = file => {
      if (!file) return;
      if (!['image/png','image/jpeg','image/webp'].includes(file.type)) return error('Choose a PNG, JPEG, or WebP image.', get('browse'));
      if (file.size > 4 * 1024 * 1024) return error('Choose an image up to 4 MB.',get('browse'));
      request?.abort(); removeImage(); draft.file = file; draft.preview = URL.createObjectURL(file); analyzerPage();
    };
    bind('browse', () => get('upload').click());
    bind('remove', () => { request?.abort(); removeImage(); analyzerPage(); get('browse').focus(); });
    get('upload').onchange = event => { select(event.target.files[0]); event.target.value = ''; };
    get('drop').ondragover = event => { event.preventDefault(); event.currentTarget.classList.add('over'); };
    get('drop').ondragleave = event => event.currentTarget.classList.remove('over');
    get('drop').ondrop = event => { event.preventDefault(); event.currentTarget.classList.remove('over'); select(event.dataTransfer.files[0]); };
  }
  get('analyzer').onsubmit = async event => {
    event.preventDefault();
    const mode = draft.mode;
    let claim = (draft.values[mode] || '').trim();
    const sourceUrl = draft.manual ? draft.sourceUrl.trim() : '';
    const passage = draft.manual ? draft.passage.trim() : '';
    if (mode < 2 && !claim) return error(mode === 0 ? 'Enter the claim or excerpt you want to analyze.' : 'Enter the headline you want to analyze.');
    if (mode === 2 && !link(claim)) return error('Enter a valid HTTP or HTTPS URL.');
    if (image && !draft.file) return error('Choose an image to analyze.',get('browse'));
    if (sourceUrl && !link(sourceUrl)) return error('Enter a valid original source URL.',get('source-url'));
    if (draft.manual && !sourceUrl && !passage) return error('Enter a source passage or a source URL.',get('passage'));
    const controller = new AbortController();
    request?.abort(); request = controller;
    const submitted = image ? draft.file.name : claim;
    const submit = get('submit'), status = get('service-message');
    submit.disabled = true;
    status.textContent = 'Preparing submission…';
    try {
      if (image && !draft.ocr) {
        const file = draft.file;
        const value = await new Promise((resolve,reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',', 2)[1]);
          reader.onerror = () => reject(new Error('This image could not be read.'));
          reader.readAsDataURL(file);
        });
        const data = await api('/api/extract',{kind:'image',value},controller.signal);
        draft.ocr = data.text; draft.ocrClaim = data.suggested_claim || data.text;
        analyzerPage(); get('ocr-claim').focus(); return;
      }
      if (image) claim = draft.ocrClaim.trim();
      if (mode === 2) claim = (await api('/api/extract',{kind:'url',value:claim},controller.signal)).text;
      if (!claim) { error('Enter the claim you want to analyze.',get('ocr-claim')); return; }
      submission = {claim, format:formats[mode], submitted, ocr:image ? draft.ocr : '', sourceUrl, date:new Date()};
      currentResult = null; resultState = 'processing'; navigate('/results');
      const result = await api('/api/analyze',{claim,mode:draft.manual?'source':new URLSearchParams(analyzerQuery).get('mode')==='corpus'?'corpus':'web',source_url:sourceUrl,source_passage:passage},controller.signal);
      if (!result || !Array.isArray(result.evidence)) resultState = 'invalid';
      else { currentResult = result; resultState = 'complete'; }
      if (location.pathname === '/results') resultsPage();
    } catch (issue) {
      if (controller.signal.aborted) return;
      if (location.pathname === '/results') { resultState = issue instanceof TypeError ? 'unavailable' : 'failed'; resultsPage(false, issue.message); }
      else if (status.isConnected) status.textContent = issue.message;
    } finally { submit.disabled = false; if (request === controller) request = undefined; }
  };
}

const groups = ['Supporting','Opposing','Mixed','Inconclusive'];
const stance = item => item.stance || ({Preserved:'Supporting',Contradicted:'Opposing','Numerical Distortion':'Opposing',Omitted:'Mixed',Exaggerated:'Mixed',Unverified:'Inconclusive'}[item.label] || '');
const titleFor = item => item.title || (link(item.source_url) ? new URL(item.source_url).hostname : 'Untitled source');
const percentage = number => Number.isFinite(number) ? (number*100).toLocaleString(undefined,{maximumFractionDigits:2}) + '%' : 'Unavailable';
const measurement = (label,value) => `<div><small>${label}</small><br><strong>${html(value)}</strong></div>`;
function evidenceMeasures(item) {
  return `<div class="row">${Number.isFinite(item.similarity)?measurement('Semantic similarity',item.similarity.toFixed(2)):''}${Object.entries(item.nli || {}).map(([name,value])=>measurement('NLI ' + name,percentage(value))).join('')}</div>`;
}
const previewOptions = [['five','Five categories · multiple claims'],['insufficient','Insufficient evidence'],['conflict','Conflicting evidence · image text'],['partial','Missing data and unsupported verdict'],['unsafe','Partial evidence and unsafe references'],...Object.entries(states).map(([id,[name]])=>[id,name])];
let previewMode = 'five', previewClaim = 0;
function previewData() {
  const source = 'Average wait time fell by 8% for riders at three central stops during the Saturday pilot. The report did not test weekday service or collect observations at outer stops.';
  const evidence = {id:'example-passage-1',title:'Saturday Shuttle Pilot Report',source_url:'https://example.org/transit/pilot-report',text:source,similarity:.79,credibility:.9,provenance:'Confirmed original source',nli:{entailment:.18,neutral:.72,contradiction:.10}};
  const claims = ['The Saturday shuttle reduced average wait time by 8%.','Average wait time fell by 8% at three central stops during the Saturday pilot.','The Saturday shuttle pilot proved that waits would be shorter everywhere.','The report tested weekday service across the full route.','The shuttle shortened waits by 80% at the three pilot stops.'];
  const notes = [['Missing scope','The claim leaves out the three-stop limit.','','for riders at three central stops'],null,['Overstated certainty','The claim presents a limited measurement as a general conclusion.','proved','three central stops'],['Reversed meaning','The report explicitly excludes weekday service.','tested weekday service','did not test weekday service'],['Changed percentage','The reported change is 8%. The claim changes it to 80%.','80%','8%']];
  const index = previewClaim;
  const selected = {label:['Omitted','Preserved','Exaggerated','Contradicted','Numerical Distortion'][index],context_collapse_score:[46,0,71.4,100,79][index],confidence:[.91,1,.8735,.96,.934][index],explanation:notes[index]?.[1] || 'The claim preserves the day, measured change, and scope.',findings:notes[index]?[notes[index]]:[],evidence:[{...evidence,stance:['Opposing','Supporting','Mixed','Opposing','Opposing'][index]}],decisive_evidence_id:evidence.id,model:'illustrative-model-04'};
  const input = {claim:claims[index],format:'Plain text',submitted:source,sourceUrl:evidence.source_url};
  if (previewMode === 'five') {
    if (index === 0) {
      selected.findings.push(['Missing time frame','The evidence limits the comparison to the survey period.','','a short survey period']);
      selected.evidence.push(
        {...evidence,id:'example-passage-2',text:'The wait-time comparison used a short survey period. The report notes that more observations would be needed before applying the figure to the full route.',stance:'Mixed',similarity:.74},
        {...evidence,id:'example-supporting',title:'Campus Mobility Review',source_url:'https://example.net/mobility',text:'The Saturday pilot reduced average wait time by 8% at the three recorded stops.',stance:'Supporting',provenance:'Related retrieved source',credibility:.74,similarity:.71},
        {id:'example-unclear',title:'Shuttle timetable note',source_url:'https://example.com/timetable',text:'The timetable specifies the pilot departure time but gives no observations of average waiting time.',stance:'Inconclusive',provenance:'User-provided source'},
        {id:'example-unknown',title:'<img src="https://example.org/illustrative.svg">',text:'Example source with unspecified stance and provenance.'},
        {id:'example-meta-only',title:'Pilot report index entry',source_url:evidence.source_url,provenance:'Related retrieved source'}
      );
      selected.combined_evidence_ids = ['example-passage-2'];
    }
    return [selected,input,claims];
  }
  if (previewMode === 'conflict') return [{label:'Unverified',explanation:'The sample timetable and service update give different dates for the first run.',evidence:[{...evidence,title:'Published sample timetable',text:'The shuttle begins on the first Saturday.',stance:'Supporting'},{...evidence,id:'example-passage-2',title:'Sample service update',text:'The shuttle begins on the second Saturday.',stance:'Opposing'}]}, {claim:'The shuttle ran on the first Saturday of the month.',format:formats[3],submitted:'Sample screenshot of a shuttle timetable',ocr:'First Saturday service, 9 a.m.'}];
  if (previewMode === 'insufficient') return [{label:'Unverified',explanation:'The available report covers only three stops.',evidence:[{id:'example-passage-3',title:'Shuttle timetable note',text:'The timetable gives no observations of average waiting time.',stance:'Inconclusive'}]},{claim:'The pilot waited less at every stop.',format:formats[1]}];
  if (previewMode === 'partial') {
    const partial = ['The shuttle route included three stops.','The shuttle ran on Saturday.','The pilot covered the full route.'];
    return [{label:previewClaim===0?'Preserved':'Unverified',evidence:[]},{claim:partial[previewClaim]},partial];
  }
  return [{label:'Preserved',findings:[['Ambiguous fragment','The sample report supplied a repeated fragment without an offset.','Saturday','Saturday'],['Invalid source offset','The example offset and quoted wording disagree.']],evidence:[{id:'example-partial',title:'Incomplete sample note',text:'Saturday appears twice. Saturday service is listed in the sample.'}]},{claim:'The schedule says Saturday. The update also says Saturday.'}];
}
function resultsPage(preview = false, issue = '') {
  let data = currentResult, input = submission, claims;
  const state = preview ? (Object.hasOwn(states,previewMode) ? previewMode : 'complete') : resultState;
  const previewBar = preview ? `<div class="card pad row between tip"><div><strong>Illustrative results preview</strong><p>Test fixtures for interface review. These values and references are illustrative.</p></div><label>Preview scenario<select id="scenario">${previewOptions.map(([key,label])=>`<option value="${key}" ${key===previewMode?'selected':''}>${label}</option>`).join('')}</select></label></div>` : '';
  const bindPreview = () => {
    if (!preview) return;
    document.querySelector('#scenario').onchange = event => { previewMode = event.target.value; previewClaim = 0; resultsPage(true); document.querySelector('#scenario').focus(); };
  };
  if (state !== 'complete' || !preview && !input) {
    const [title,description,glyph] = states[state] || states.invalid;
    const pending = ['loading','queued','processing'].includes(state);
    render(`${previewBar}${intro('Analysis results')}<section class="card state" aria-live="polite"><span class="badge">${glyph}</span><h2 class="listing">${title}</h2><p>${html(issue || description)}</p>${pending?'<progress class="meter" aria-label="Analysis progress"></progress>':''}${preview && state==='processing'?'<p>Reported stage: Evidence retrieval.</p>':''}<div class="row">${primary(pending?'Back to analyzer':'Go to Claim Analyzer')}${pending&&!preview?button('Cancel','cancel'):''}</div></section>`);
    const cancel = document.querySelector('#cancel');
    if (cancel) cancel.onclick = () => { request?.abort(); resultState = 'cancelled'; resultsPage(); };
    bindPreview(); return;
  }
  if (preview) [data,input,claims] = previewData();
  const rows = data.evidence || [];
  const passages = rows.filter(item=>item.text);
  const counts = groups.map(group=>passages.filter(item=>stance(item)===group).length);
  const found = examples.find(item=>item[0]===data.label);
  const conflict = /different verdicts/i.test(data.explanation || '') || preview && previewMode==='conflict';
  const score = data.context_collapse_score;
  const confidence = data.confidence;
  const predictions = data.trained_model_prediction;
  const findings = data.findings || (found && data.label !== 'Preserved' && data.explanation ? [[found[1],data.explanation]] : []);
  const chosen = rows.findIndex(item=>item.id===data.decisive_evidence_id);
  let selected = chosen >= 0 ? chosen : rows.findIndex(item=>item.text);
  let filter = '', sort = '';
  const refs = [...new Set([data.decisive_evidence_id,...(data.combined_evidence_ids||[])].filter(Boolean))];
  const sourceUrl = link(input.sourceUrl);
  render(`${previewBar}<h1>Analysis results</h1><div class="row between"><span class="badge">✓ Analysis complete</span>${primary('Analyze another claim','/analyze?new=1')}</div>
  ${claims?.length>1?`<div class="card pad row between listing"><strong>Extracted claims　<small>${claims.length} available</small></strong><label><span hidden>Extracted claim</span><select id="claim-select">${claims.map((claim,i)=>`<option value="${i}" ${i===previewClaim?'selected':''}>Claim ${i+1} · ${html(claim)}</option>`).join('')}</select></label></div>`:''}
  <nav class="row subnav" aria-label="Results sections"><a href="#verdict">Verdict and scores</a><a href="#findings">Findings</a><a href="#evidence">Evidence library</a></nav>
  <div class="split result-grid"><div class="stack">
  ${card('▤　Extracted factual claim',`<blockquote>${html(input.claim)}</blockquote><hr><h4>Submission details</h4>${input.format?measurement('Input format',input.format):''}${input.date?measurement('Analyzed',input.date.toLocaleString()):''}${sourceUrl?`<div><small>Original source URL</small><br><a href="${html(sourceUrl)}" target="_blank" rel="noopener noreferrer">${html(sourceUrl)}</a></div>`:''}${input.submitted?`<div class="soft listing"><strong>Submitted content</strong><div>${html(input.submitted)}</div></div>`:'<p>Submitted content is unavailable.</p>'}${input.ocr?`<div class="soft listing"><strong>Text extracted from image</strong><div>${html(input.ocr)}</div></div>`:''}`)}
  ${card('▤　Explanation',`<p>${html(data.explanation || 'An explanation is unavailable for this claim.')}</p>`,'id="findings"')}
  ${card('☷　Detected distortions',findings.length?findings.map(([title,description,claimFragment,sourceFragment],index)=>`<div class="card pad" id="finding-${index}"><h4>${html(title)}</h4><p>${html(description)}</p>${claimFragment||sourceFragment?`<div class="pair listing"><div class="soft">${measurement('Claim fragment',claimFragment||'No claim fragment supplied.')}</div><div class="soft">${measurement('Source fragment',sourceFragment||'Unavailable')}</div></div>`:''}</div>`).join(''):'<p>No itemized distortion findings were provided.</p>')}
  </div><aside class="stack summary" id="verdict">
  <div class="card pad category" data-label="${html(data.label)}" style="border-left:3px solid var(--accent)"><small>${found?'Distortion category':'Evidence outcome'}</small><h3 class="listing"><span class="badge">${found?.[2] || '!'}</span> ${found?.[1] || (conflict?'Conflicting evidence':'Insufficient evidence')}</h3><p>${found?.[3] || 'Try narrowing the claim or providing the original source.'}</p>${found?'':'<a href="/analyze">Return to the analyzer</a>'}</div>
  ${found ? card('Context Collapse Score',Number.isFinite(score)?`<div class="gauge"><svg viewBox="0 0 210 112" role="img" aria-label="${score} out of 100"><path d="M15 99 A90 90 0 0 1 195 99" fill="none" stroke="var(--line)" stroke-width="10"/><path d="M15 99 A90 90 0 0 1 195 99" pathLength="100" fill="none" stroke="var(--accent)" stroke-width="10" stroke-dasharray="${Math.max(0,Math.min(100,score))} 100"/><text x="105" y="86" text-anchor="middle">${score}</text></svg><div class="row between"><small>0 · Full fidelity</small><small>100 · Maximum collapse</small></div></div>`:'<p>Score unavailable.</p>') + card('Model confidence',`${Number.isFinite(confidence)?`<strong>${percentage(confidence)}</strong><progress class="meter" value="${confidence}" max="1" aria-label="Model confidence"></progress>`:'<p>Confidence unavailable.</p>'}<p>How confident the model is in its category assignment.</p>`) : ''}
  ${data.provisional_assessment || input.sourceUrl || data.source_mode ? card('Analysis limitations',`<p>${data.provisional_assessment ? 'Independent corroboration is still needed.' : 'Review the original evidence before drawing a factual conclusion.'}</p>`) : ''}
  ${refs.length ? card('▤　Evidence references',refs.map(id=>{const index=rows.findIndex(item=>item.id===id); return index<0?`<span class="badge">Unavailable · ${html(id)}</span>`:`<button type="button" data-reference="${index}">${html(titleFor(rows[index]))} · ${html(id)}</button>`;}).join('')) : ''}
  </aside></div>
  <div id="comparison" class="listing"></div>
  <div class="listing">${card('▤　Evidence library',rows.length?`<div class="tiles">${[['Total passages',passages.length],['Identified sources',new Set(rows.map(item=>link(item.source_url)).filter(Boolean)).size],...groups.map((group,i)=>[group+' passages',counts[i]])].map(([label,value])=>`<div class="card pad">${measurement(label,value)}</div>`).join('')}</div>${passages.some(item=>!stance(item))?`<p>Passages without a stance: ${passages.filter(item=>!stance(item)).length}</p>`:''}<hr><div class="row between"><div class="row" id="filters">${['All evidence',...groups].map((name,i)=>`<button type="button" data-filter="${i?name:''}">${name} ${i?counts[i-1]:passages.length}</button>`).join('')}</div><label>Sort by<select id="sort"><option value="">Backend order</option><option value="similarity">Semantic similarity</option><option value="credibility">Source credibility</option></select></label></div><div id="evidence-records" class="listing"></div>`:'<p>No evidence records were returned for this claim.</p>','id="evidence"')}</div>
  ${rows.length || predictions ? `<details class="card pad listing"><summary>Technical analysis</summary>${data.model?measurement('Model version',data.model):''}${predictions?`<div class="listing"><h4>Trained model prediction</h4><p>${html(typeof predictions === 'string' ? predictions : predictions.label || 'VitaminC classifier')}</p></div>`:''}<div class="listing" id="technical"></div></details>`:''}`);
  bindPreview();
  const claimSelect = document.querySelector('#claim-select');
  if (claimSelect) claimSelect.onchange = event => { previewClaim = Number(event.target.value); resultsPage(true); document.querySelector('#claim-select').focus(); };
  const jump = id => { const target = document.getElementById(id); if (target) { target.tabIndex = -1; target.focus({preventScroll:true}); target.scrollIntoView({block:'start'}); } };
  function comparison() {
    const item = rows[selected];
    if (!item || !item.text) return;
    const related = findings.filter((finding,index)=>!preview || previewMode==='unsafe' || (previewMode==='five' && previewClaim===0 ? index===selected : selected===chosen));
    const fragment = related[0] || [];
    document.querySelector('#comparison').innerHTML = card('◫　Claim–source comparison',`${passages.length>1?`<label>Evidence passage<select id="evidence-select">${rows.map((row,i)=>row.text?`<option value="${i}" ${i===selected?'selected':''}>${html(titleFor(row))} · ${html(row.id)}</option>`:'').join('')}</select></label>`:''}
    <div class="pair"><div class="soft"><strong class="accent">Extracted claim</strong><div>${highlight(input.claim,fragment[2])}</div></div><div class="soft"><strong class="accent">Source passage</strong><p>${html(titleFor(item))}</p><span class="badge">${html(stance(item)||'Stance unavailable')}</span><div>${highlight(item.text,fragment[3])}</div></div></div>
    <div class="row between listing">${fragment[2]||fragment[3]?'<small>Highlighted text matches wording identified by the analysis.</small>':''}${button('View evidence card','view-record')}</div>${related.length?`<hr><strong>Reported changes</strong><ul>${related.map(([title,description])=>`<li><strong>${html(title)}</strong><p>${html(description)}</p></li>`).join('')}</ul>`:''}`);
    const selector = document.querySelector('#evidence-select');
    if (selector) selector.onchange = event => { selected = Number(event.target.value); comparison(); library(); document.querySelector('#evidence-select').focus(); };
    document.querySelector('#view-record').onclick = () => { filter = ''; library(); jump('record-' + selected); };
    const technical = document.querySelector('#technical');
    if (technical) technical.innerHTML = `<h4>Selected passage measurements</h4><p>${html(titleFor(item))}</p>${evidenceMeasures(item)}<details><summary>About these measurements</summary><p>Semantic similarity measures meaning overlap. Natural language inference estimates how the passage relates to the claim.</p></details>`;
  }
  function library() {
    const list = document.querySelector('#evidence-records');
    if (!list) return;
    document.querySelectorAll('[data-filter]').forEach(control=>{control.classList.toggle('on',control.dataset.filter===filter); control.setAttribute('aria-pressed',control.dataset.filter===filter);});
    const matching = rows.map((item,index)=>({item,index})).filter(({item})=>!filter||stance(item)===filter);
    if (sort) matching.sort((left,right)=>(right.item[sort]??-Infinity)-(left.item[sort]??-Infinity));
    list.innerHTML = `<p>Showing ${matching.length} evidence ${matching.length===1?'record':'records'}</p>${matching.map(({item,index})=>{
      const url = link(item.source_url);
      return `<article class="card pad evidence" id="record-${index}"><div class="row between"><h4>${html(titleFor(item))}</h4><span class="badge">${html(stance(item)||'Stance unavailable')}</span></div>
      ${item.text ? (item.text.length>360?`<details class="soft"><summary>Read full passage</summary><p>${html(item.text)}</p></details>`:`<p class="soft">${html(item.text)}</p>`) : '<p>Passage text is unavailable.</p>'}
      <div class="row listing">${measurement('Source credibility',percentage(item.credibility))}${item.provenance?measurement('Provenance',item.provenance):''}</div>
      ${item.nli||Number.isFinite(item.similarity)?`<details><summary>Passage measurements</summary>${evidenceMeasures(item)}</details>`:''}
      <hr><div class="row">${item.text?`<button type="button" data-compare="${index}">${index===selected?'View in comparison':'Compare passage'}</button>`:''}${url?`<a class="button" href="${html(url)}" target="_blank" rel="noopener noreferrer">↗ Open source</a>`:'<small>Source link unavailable</small>'}<small>${html(item.id)}</small></div></article>`;
    }).join('')}`;
    list.querySelectorAll('[data-compare]').forEach(control=>control.onclick=()=>{selected=Number(control.dataset.compare);comparison();library();jump('comparison');});
  }
  document.querySelectorAll('[data-reference]').forEach(control=>control.onclick=()=>{filter=''; library(); jump('record-'+control.dataset.reference);});
  document.querySelectorAll('[data-filter]').forEach(control=>control.onclick=()=>{filter=control.dataset.filter;library();});
  const sortSelect = document.querySelector('#sort');
  if (sortSelect) sortSelect.onchange = event => {sort=event.target.value;library();};
  comparison(); library();
}

const stages = [
 ['User input','Capture the wording the reader wants to check and an optional original source URL.','A text excerpt, headline, URL, or screenshot.','A validated submission for the backend.','React · FastAPI','The backend prepares the submitted format.'],
 ['Input processing and OCR','Read text from the input and prepare it for analysis.','The original submission.','Extracted or normalized text.','PaddleOCR or Tesseract · Requests · BeautifulSoup','Prepared text goes to claim extraction.'],
 ['Claim extraction and preprocessing','Identify factual claims, key entities, and quantities in the text.','Normalized text.','Candidate claims and structured details.','spaCy · Named Entity Recognition','Claims guide source discovery. A supplied original source can proceed to passage retrieval.'],
 ['Query expansion and live internet search','Expand search terms to find candidate sources when an original source is unavailable.','Extracted claims and key entities.','Candidate source URLs and documents.','Brave Search API or Tavily, proposed','Candidate sources are evaluated before passages are retrieved.'],
 ['Source credibility evaluation','Evaluate candidate sources using signals such as publisher authority and reliability.','Candidate sources and available metadata.','Source assessments for retrieval and interpretation.','Backend source evaluation','Source documents and assessment metadata go to passage retrieval.'],
 ['Evidence retrieval using FAISS','Retrieve passages relevant to a claim from the supplied source or discovered documents.','A claim, source documents, and their embeddings.','Relevant passages associated with the claim.','Sentence-Transformers · DPR where applicable · FAISS','Retrieved passages are paired with the claim for semantic analysis.'],
 ['Transformer semantic analysis and NLI','Compare meaning and assess whether each passage supports, conflicts with, or leaves the claim unresolved.','Claim and passage pairs.','Separate similarity and inference signals.','BERT · RoBERTa · DeBERTa','Similarity and inference signals join the numerical and linguistic findings.'],
 ['Numerical and linguistic distortion detection','Look for changed numbers, qualifiers, scope, or strength of language.','Claims, passages, and structured details.','Candidate distortion features and relevant text spans.','NLP · Numeric and linguistic signals','The backend combines these features to support classification.'],
 ['Feature fusion and classification','Combine semantic, inference, numerical, and linguistic signals to assess the claim.','Signals from evidence and distortion checks.','A category and Context Collapse Score when evidence permits.','PyTorch · scikit-learn','The verdict brings together the assessment and the evidence.'],
 ['Explainable verdict generation','Connect the finding to evidence and surface uncertainty or limitations.','Classification signals, passages, and source assessments.','A structured result with explanations, evidence references, and uncertainty where appropriate.','FastAPI · React results dashboard','FastAPI returns the result for display in React.']
];
const glossary = [
 ['OCR','Optical character recognition extracts readable characters from a screenshot or image.'],
 ['Named Entity Recognition','Identifies names and other structured mentions such as organizations and locations.'],
 ['Query expansion','Adds related wording to a search query to help find relevant sources.'],
 ['Sentence embeddings','Numeric vectors represent aspects of a sentence’s meaning for comparison.'],
 ['Semantic similarity','Measures how closely two pieces of text align in meaning.'],
 ['FAISS','A library for finding nearby vectors in an index.'],
 ['BERT','A transformer model that represents text using surrounding words.'],
 ['RoBERTa','A BERT-based model trained with a revised pretraining approach.'],
 ['DeBERTa','A transformer model that represents word content and relative position separately.'],
 ['Natural Language Inference','Estimates whether a passage supports, conflicts with, or leaves a claim unresolved.'],
 ['Entailment','The passage provides enough information to support the claim.'],
 ['Neutrality','The passage leaves the claim unresolved.'],
 ['Contradiction','The passage conflicts with the claim.'],
 ['Feature fusion','Combines semantic, numerical, and linguistic signals for the classifier.'],
 ['Context Collapse Score','A score from 0 for full contextual fidelity to 100 for maximum context collapse.'],
 ['Model confidence','The model’s confidence in its category assignment.']
];
function methodology() {
  render(`${intro('How it works','Explore the proposed path from a submitted claim to a verdict that explains what the evidence supports.','Methodology')}
  <div class="choices"><div class="stack">${stages.map(([name],index)=>button(String(index+1).padStart(2,'0')+'　'+name,'stage-'+index)).join('')}</div><div class="card pad" id="stage-content"></div></div>
  <section class="section"><h2>Proposed architecture</h2><div class="stack">${card('React frontend','<p>Sends the selected input and optional source URL to FastAPI and renders the structured response.</p>')}<div class="accent">↓ Request and structured response</div>${card('FastAPI backend','<p>Coordinates input processing, source discovery, evidence retrieval, and model inference.</p>')}<div class="accent">↓ Backend-coordinated processing and storage</div><div class="tiles">${[['OCR and input processing','Extracts and normalizes submitted text.'],['Retrieval pipeline','Discovers and assesses relevant sources.'],['ML and NLP modules','Extract claims and compare evidence.'],['PostgreSQL','Provides planned storage for analysis records.']].map(([t,p])=>`<div class="soft"><strong>${t}</strong><p>${p}</p></div>`).join('')}</div></div></section>
  <section class="section"><h2>Reading a result responsibly</h2><ul class="muted"><li>Read model confidence as confidence in the category assignment. Check the evidence before drawing a factual conclusion.</li><li>Credibility concerns the source. Relevance concerns the passage’s relationship to the claim.</li><li>Use semantic similarity alongside the evidence. Similar sentences can differ in scope, certainty, or numbers.</li><li>Insufficient or conflicting evidence can leave the verdict unresolved.</li><li>Treat a related passage as supporting context until the original source is confirmed.</li></ul></section>
  <section class="section"><h2>Technical glossary</h2><div class="pair">${glossary.map(([term,meaning])=>`<details class="card pad"><summary>${term}</summary><p>${meaning}</p></details>`).join('')}</div></section><div class="listing">${primary('Go to claim analyzer')}</div>`);
  function select(index,focus) {
    const [name,description,...values] = stages[index];
    document.querySelector('#stage-content').innerHTML = `<div class="eyebrow">Stage ${index+1} of 10</div><h2>${name}</h2><p>${description}</p><hr><div class="pair">${values.map((value,i)=>`<div><strong>${['Expected input','Expected output','Relevant technologies','Handoff'][i]}</strong><p>${value}</p></div>`).join('')}</div><div class="row listing">${button('Previous stage','previous')}${button('Next stage →','next')}</div>`;
    stages.forEach((_,i)=>{const item=document.querySelector('#stage-'+i);item.classList.toggle('on',i===index);item.setAttribute('aria-pressed',i===index);});
    for (const [id,offset] of [['previous',-1],['next',1]]) {
      const control = document.getElementById(id);
      control.disabled = !stages[index+offset];
      control.onclick = () => select(index+offset,id);
    }
    if(focus) { const target=document.getElementById(focus); (target.disabled?document.querySelector('#stage-'+index):target).focus(); }
  }
  stages.forEach((_,i)=>document.querySelector('#stage-'+i).onclick=()=>select(i));
  select(0);
}
const adminSections = [
 ['overview','Overview','System overview','Review analysis activity, the active model, and backend service status.'],
 ['sources','Trusted sources','Trusted source corpus','Review source provenance, corpus inclusion, and indexing status.'],
 ['datasets','Datasets','Dataset management','Inspect dataset versions, validation, and labeled sample counts.'],
 ['models','Models','Model registry','Review versions, training status, and deployment metadata.'],
 ['evaluation','Model evaluation','Model evaluation','Inspect reported classification metrics, class performance, and confusion matrices.'],
 ['retrieval','Retrieval and index','Evidence retrieval','Review retrieval evaluation and the backend-reported FAISS index state.'],
 ['logs','Activity logs','System and analysis logs','Review sanitized operational events and their status.'],
 ['capabilities','Capabilities','System capabilities','Review supported inputs, upload restrictions, and backend feature availability.']
];
const modelRows = [['Illustrative transformer','DeBERTa','sample-3','Completed','Evaluated','Deployed','Yes'],['Illustrative baseline','BERT','sample-2','Completed','Evaluated','Retired','No'],['Illustrative candidate','RoBERTa','sample-1','Queued','Pending','Staged','No']];
const adminTables = {
 sources:['Source records',['Title','Publisher','Domain','Provenance','Verification','Corpus inclusion','Indexing status'],[
  ['Illustrative Lakeside Mobility Register','Lakeside Research Desk','archive.example.org','Independently verified','Verified','Included','Indexed'],
  ['Illustrative Riverbank Survey Notes','Field Notes Office','archive.example.org','User added','Pending','Pending','Queued'],
  ['Illustrative North Pier Bulletin','Lakeside Research Desk','archive.example.org','User added','Unverified','Pending','Not indexed'],
  ['Illustrative Footpath Access Memo','Example Planning Bench','archive.example.org','Independently verified','Verified','Included','Indexed'],
  ['Illustrative Coastal Route Archive','Field Notes Office','archive.example.org','User added','Rejected','Excluded','Not indexed'],
  ['Illustrative Central Stop Register','Example Planning Bench','archive.example.org','Independently verified','Verified','Included','Indexed'],
  ['Illustrative Pilot Calendar','Field Notes Office','archive.example.org','User added','Pending','Pending','Queued']
 ],[4,6]],
 datasets:['Dataset versions',['Dataset','Version','File format','Records','Validation'],[['Illustrative Transit Statements','sample-2','CSV',72,'Valid'],['Illustrative Policy Notices','sample-1','JSONL','Unavailable','Pending'],['Illustrative Archive Extract','sample-1','JSON',0,'Invalid']],[2,4]],
 models:['Model versions',['Model','Architecture','Version','Training status','Evaluation status','Deployment status','Active model'],modelRows,[1,3]],
 logs:['Operational events',['Timestamp','Event type','Severity','Component','Status'],[
 ['Analysis completed','Info','Analysis','Completed'],['Index status changed','Info','Indexing','Completed'],['Dataset validation pending','Warning','Datasets','Pending'],['Search service unavailable','Warning','Search','Failed'],['Index refresh failed','Error','Indexing','Failed'],['Source verification pending','Info','Sources','Pending']
 ].map(row=>['Feb 12, 2025, 4:00 PM',...row]),[2,3,4]]
};
const statusStyle = value => /^(Available|Ready|Verified|Indexed|Valid|Completed|Evaluated|Deployed|Pending|Queued|Failed|Error|Warning|Invalid|Rejected|Unavailable|Staged|Retired|Info|Degraded)$/.test(value) ? `<span class="badge ${/Failed|Error|Invalid|Rejected/.test(value)?'bad':/Pending|Queued|Warning|Degraded/.test(value)?'warn':''}">${html(value)}</span>` : html(value);
const properties = entries => `<dl class="properties">${entries.map(([key,value])=>`<div><dt>${html(key)}</dt><dd>${statusStyle(value)}</dd></div>`).join('')}</dl>`;
const sampleServices = [['FastAPI','Available'],['OCR','Unavailable'],['Model inference','Available'],['Evidence retrieval','Available'],['Live search','Degraded'],['Indexing','Available'],['Saved history','Unavailable']];
const distribution = () => examples.map((item,i) => {const value=[31,20,12,9,0][i];return `<div class="row between"><span>${item[1]}</span><small>${value}</small></div><progress class="meter" max="31" value="${value}" aria-label="${item[1]}"></progress>`;}).join('');
function adminPage(route) {
  const preview = route.startsWith('/admin-preview');
  const base = preview ? '/admin-preview' : '/admin';
  const tab = route.split('/')[2] || 'overview';
  const entry = adminSections.find(item=>item[0]===tab);
  if (!entry) return notFound();
  const [key,label,title,description] = entry;
  main.innerHTML = `<div class="wrap page admin"><aside class="card pad"><div class="eyebrow">ContextGuard</div><h3>Administration</h3><details ${matchMedia('(min-width:821px)').matches?'open':''}><summary>Sections</summary><nav aria-label="Administration">${adminSections.map(([id,name])=>`<a ${id===key?'aria-current="page"':''} href="${base}${id==='overview'?'':'/'+id}">${name}</a>`).join('')}</nav></details><hr><a href="/">← Main website</a></aside><div class="stack"><div><p><a href="/">Home</a> › <a href="${base}">Administration</a>${key==='overview'?'':' › '+label}</p>${preview?'<span class="badge">Illustrative admin preview</span>':''}<h1 class="listing">${title}</h1><p class="lead">${description}</p>${preview?'<p class="notice listing">Fictional records and metrics for interface review. Administrative access and operations are unavailable.</p>':''}</div><div class="stack" id="admin-content"></div></div></div>`;
  const content = document.querySelector('#admin-content');
  if (!preview) {
    content.innerHTML = card('⚿　Administration access unavailable','<p>Administrator authentication requires a confirmed backend session. Management data and operations are unavailable.</p>');
    return;
  }
  function modal(title,body) {
    const old = document.querySelector('dialog');
    old?.close(); old?.remove();
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-labelledby','dialog-title');
    dialog.innerHTML = `<div class="row between tip"><h2 id="dialog-title">${html(title)}</h2><form method="dialog"><button aria-label="Close">×</button></form></div>${body}`;
    document.body.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove());
    dialog.showModal();
    return dialog;
  }
  function review(title, text, action) {
    modal(title,`<p>${text}</p><p class="listing">This action requires a confirmed, authorized backend API.</p><form class="row listing" method="dialog"><button disabled>${action}</button><button>Cancel</button></form>`);
  }
  function prepare(dataset) {
    const fieldList = dataset ? [['Dataset name','text'],['Dataset version','text'],['Description','textarea'],['Dataset file · CSV, JSON or JSONL','file','.csv,.json,.jsonl']] : [['Source title','text'],['Source URL','url'],['Publisher','text'],['Source type','text'],['Publication date','date'],['Reference document · PDF or TXT','file','.pdf,.txt']];
    const dialog = modal(dataset?'Prepare dataset upload':'Prepare a source',`<p>Drafts are checked locally. Saving and uploads require an authorized backend.</p><form class="stack listing">${fieldList.map(([label,type,accept],i)=>`<label>${label}${type==='textarea'?'<textarea></textarea>':`<input type="${type}" ${accept?'accept="'+accept+'"':''} ${i<2||dataset&&type==='file'?'required':''}>`}</label>`).join('')}<div class="row"><button class="primary">Check draft</button><button disabled>${dataset?'Upload dataset':'Save source'}</button></div><p role="status"></p></form>`);
    const form = dialog.querySelector('form.stack');
    form.onsubmit = event => {event.preventDefault();const file=form.querySelector('[type=file]').files[0]; const extensions=dataset?/\.(csv|jsonl?)$/i:/\.(pdf|txt)$/i; form.querySelector('[role=status]').textContent=file&&!extensions.test(file.name)?'Choose a file with a supported extension.':'Draft fields checked locally.';};
  }
  if (adminTables[key]) {
    const [heading,columns,rows,filters] = adminTables[key];
    const actions = {sources:button('Prepare source','prepare','primary'),datasets:button('Prepare dataset upload','prepare','primary'),models:button('Compare versions','compare')+button('Review training request','review','primary')};
    content.innerHTML = `${actions[key]?`<div class="row">${actions[key]}</div>`:''}${card(heading,`<div class="tiles tip"><label>Search records<input id="record-query" type="search" placeholder="Search records"></label>${filters.map(index=>`<label>${columns[index]}<select data-column="${index}"><option value="">All</option>${[...new Set(rows.map(row=>row[index]))].map(value=>`<option>${html(value)}</option>`).join('')}</select></label>`).join('')}</div><div id="admin-table"></div>`)}`;
    let pageIndex = 0, column = -1, direction = 1;
    function redraw() {
      const query = document.querySelector('#record-query').value.toLowerCase();
      const active = [...content.querySelectorAll('[data-column]')];
      const filtered = rows.map((row,index)=>({row,index})).filter(({row})=>row.join(' ').toLowerCase().includes(query)&&active.every(select=>!select.value||String(row[select.dataset.column])===select.value));
      if (column>=0) filtered.sort((a,b)=>direction*String(a.row[column]).localeCompare(String(b.row[column]),undefined,{numeric:true}));
      const last = Math.max(0,Math.ceil(filtered.length/5)-1);
      const table = document.querySelector('#admin-table');
      table.innerHTML = `<p>${filtered.length} records</p><div class="scroll-table"><table><thead><tr>${columns.map((name,i)=>`<th aria-sort="${column===i?(direction===1?'ascending':'descending'):'none'}"><button type="button" data-sort="${i}">${name} ↕</button></th>`).join('')}<th>Details</th></tr></thead><tbody>${filtered.slice(pageIndex*5,pageIndex*5+5).map(({row,index})=>`<tr>${row.map(value=>`<td>${statusStyle(value)}</td>`).join('')}<td><button type="button" data-record="${index}">View</button></td></tr>`).join('')}</tbody></table></div><div class="row between listing"><p>Page ${pageIndex+1} of ${last+1}</p><div class="row">${button('‹ Previous','admin-prev')}${button('Next ›','admin-next')}</div></div>`;
      const prev = document.querySelector('#admin-prev'), next = document.querySelector('#admin-next');prev.disabled=!pageIndex;next.disabled=pageIndex===last;
      prev.onclick=()=>{pageIndex--;redraw();}; next.onclick=()=>{pageIndex++;redraw();};
      table.querySelectorAll('[data-sort]').forEach(control=>control.onclick=()=>{const index=Number(control.dataset.sort);direction=index===column?-direction:1;column=index;pageIndex=0;redraw();table.querySelector('[data-sort="'+index+'"]').focus();});
      table.querySelectorAll('[data-record]').forEach(control=>control.onclick=()=>{const row=rows[control.dataset.record];const dialog=modal(key==='logs'?row[1]:row[0],properties(columns.map((name,i)=>[name,row[i]]))+(key==='datasets'&&row[4]==='Valid'?card('Dataset label distribution',distribution()):'')+(key==='sources'?`<div class="row">${button('Prepare metadata update','metadata')}${button('Review removal','removal')}</div>`:'')); if (key==='sources') {dialog.querySelector('#metadata').onclick=()=>prepare(false);dialog.querySelector('#removal').onclick=()=>review('Review source removal','Review removal of the selected source.','Remove source');}});
    }
    content.querySelector('#record-query').oninput=()=>{pageIndex=0;redraw();};
    content.querySelectorAll('[data-column]').forEach(select=>select.onchange=()=>{pageIndex=0;redraw();});
    if (content.querySelector('#prepare')) content.querySelector('#prepare').onclick=()=>prepare(key==='datasets');
    if (key==='models') {
      content.querySelector('#review').onclick=()=>review('Review training request','An authorized training job needs a confirmed model configuration and dataset version.','Request training');
      content.querySelector('#compare').onclick=()=>{
        const dialog=modal('Compare model metadata',`<div class="pair">${[0,1].map(i=>`<div><label>Model version ${i+1}<select data-version="${i}">${modelRows.map((row,j)=>`<option value="${j}" ${i===j?'selected':''}>${row[0]} ${row[2]}</option>`).join('')}</select></label><div data-meta="${i}"></div></div>`).join('')}</div>`);
        dialog.querySelectorAll('[data-version]').forEach(select=>{select.onchange=()=>{const row=modelRows[select.value];dialog.querySelector('[data-meta="'+select.dataset.version+'"]').innerHTML=properties(columns.slice(1).map((name,i)=>[name,row[i+1]]));};select.onchange();});
      };
    }
    redraw(); return;
  }
  const metrics = values => `<div class="tiles">${values.map(([name,value])=>`<div class="card pad"><strong class="muted">${name}</strong><h3>${value}</h3></div>`).join('')}</div>`;
  if (key==='overview') content.innerHTML = card('Operations summary','<p>Latest reported activity and the versions serving the analysis workflow.</p>','data-operations')+metrics([['Total analyses',84],['Completed',78],['Failed',0],['Pending',6],['Trusted sources',7],['Datasets',3]])+`<div class="pair">${card('Analysis outcomes',distribution()+'<hr><h4>Uncertain outcomes</h4>'+properties([['Insufficient evidence',4],['Conflicting evidence',2]]))}<div class="stack">${card('Active versions',properties([['Active model version','Illustrative transformer · sample-3'],['FAISS index status','Ready']]))}${card('Service availability',properties(sampleServices))}</div></div>`;
  if (key==='capabilities') content.innerHTML = `<div class="pair">${card('API and input limits',properties([['API version','sample-1'],['Supported inputs','text, headline, url, image'],['Maximum upload','10,485,760 bytes'],['Accepted upload types','image/png, image/jpeg'],['Index status','Ready']]))}${card('Reported capabilities',properties([...sampleServices,...['Administrative reads','Corpus management','Dataset management','Model training','Model activation','Index rebuild','Operational logs'].map(label=>[label,'Unavailable'])]))}</div>`;
  if (key==='evaluation'||key==='retrieval') {
    const retrieval=key==='retrieval';
    const runNames=retrieval?['Illustrative reranker','Illustrative retrieval baseline']:['Illustrative transformer','Illustrative baseline'];
    const classification=[['Accuracy',74],['Precision',74],['Recall',74],['F1-score',74],['Macro precision',71],['Macro recall',72],['Macro F1',71],['Micro precision',74],['Micro recall',74],['Micro F1',74],['Weighted F1',74]];
    const retrievalMetrics=[['Recall@5',62],['Recall@10',77],['Recall@20',85],['Retrieval precision',40],['Mean reciprocal rank',58],['Retrieval latency',115]];
    content.innerHTML = `${retrieval?card('FAISS index overview',button('Review index rebuild','rebuild')+properties([['Index identifier','sample-index-01'],['Index type','Flat'],['Index version','sample-2'],['Embedding dimension',384],['Indexed documents',7],['Indexed passages',48],['Embedding model','Illustrative encoder'],['Embedding model version','sample-2'],['Corpus version','sample-3'],['Index status','Ready'],['Backend-reported error','Unavailable']])):''}<div class="card pad pair"><label>Evaluation run<select id="run">${runNames.map((name,i)=>`<option value="${i}">${name}</option>`).join('')}</select></label><label>Compare with a compatible run<select id="compare-run"><option value="">Choose a run</option></select></label></div><div id="run-details" class="stack"></div>`;
    const run=content.querySelector('#run'), compare=content.querySelector('#compare-run');
    function runDetails() {
      const selected=Number(run.value);
      const raw=retrieval?retrievalMetrics:classification;
      const valueFor=(name,value,index)=>name==='Retrieval latency'?(value+index*22)+' ms':(value-index*7)+'%';
      const table=(headers,rows)=>`<div class="scroll-table"><table><thead><tr>${headers.map(value=>`<th>${html(value)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(value=>`<td>${html(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      const differences=compare.value!==''?card('Run comparison',table(['Metric',runNames[selected],runNames[Number(compare.value)]],raw.map(([name,value])=>[name,valueFor(name,value,selected),valueFor(name,value,Number(compare.value))]))):'';
      const matrix=[[8,1,0,1,0],[1,7,0,1,2],[0,2,8,0,0],[1,0,1,7,1],[0,0,1,1,7]];
      const classScores=[[80,80,80],[64,70,67],[80,80,80],[70,70,70],[78,70,74]];
      const classDetails=retrieval||selected!==0?'':card('Per-class performance',table(['Category','Precision','Recall','F1-score','Sample support'],examples.map((item,i)=>[item[1],...classScores[i].map(value=>value+'%'),10])))+card('Confusion matrix','<p>Rows are predicted. Columns are actual.</p>'+table(['Predicted / actual',...examples.map(item=>item[1])],examples.map((item,i)=>[item[1],...matrix[i]])));
      content.querySelector('#run-details').innerHTML=metrics(raw.map(([name,value])=>[name,valueFor(name,value,selected)]))+differences+card('Evaluation details',properties([['Model or baseline version',selected?'sample-2':'sample-3'],['Evaluation dataset',retrieval?'Illustrative reference queries':'Illustrative held-out statements'],['Samples',retrieval?26:50],['Methodology','Fixed example split']])+'<p>Illustrative scores for interface review.</p>')+classDetails;
    }
    run.onchange=()=>{compare.innerHTML=`<option value="">Choose a run</option><option value="${1-Number(run.value)}">${runNames[1-Number(run.value)]}</option>`;runDetails();};compare.onchange=runDetails;run.onchange();
    if(retrieval) content.querySelector('#rebuild').onclick=()=>review('Review index rebuild','A rebuild would refresh the passages available from the selected corpus version.','Rebuild index');
  }
}
function notFound() {
  render(`${intro('Page not found')}<div class="card state"><h2>We couldn’t find this page.</h2><p>Check the address or return to the homepage.</p>${primary('Go to homepage','/')}</div>`);
}
let analyzerQuery;
function draw() {
  const route = location.pathname.replace(/\/$/,'') || '/';
  if(route==='/') homePage();
  else if(route==='/analyze') {
    const search=location.search;
    if(search!==analyzerQuery) {
      analyzerQuery=search;
      const query=new URLSearchParams(search);
      if(query.has('new') || query.has('example')) {
        if(draft.preview) URL.revokeObjectURL(draft.preview);
        Object.assign(draft,{mode:0,values:['','',''],manual:false,passage:'',sourceUrl:'',file:null,preview:'',ocr:'',ocrClaim:''});
      }
      const example=query.has('example') ? examples[Number(query.get('example'))] : undefined;
      if(example) {draft.values[0]=example[5];draft.passage=example[4];draft.manual=true;}
    }
    analyzerPage();
  }
  else if(route==='/results') resultsPage();
  else if(route==='/results-preview') resultsPage(true);
  else if(route.startsWith('/results/')) {
    render(`${intro('Analysis results')}<div class="card state"><h2>Analysis service unavailable</h2><p>Opening a saved analysis requires a connection to the analysis service.</p>${primary('Go to Claim Analyzer')}</div>`);
  }
  else if(route==='/how-it-works') methodology();
  else if(route==='/categories') {
    render(`${intro('Distortion categories','Compare five ways a claim can preserve or change its source. Each example isolates one kind of change.','Context collapse')}${examplePanel()}<section class="section"><h2>How the categories differ</h2><div class="tiles">${[['Omission and exaggeration','Omission removes a condition or qualification. Exaggeration adds strength or certainty.'],['Exaggeration and contradiction','Exaggeration stretches a finding. Contradiction reverses or conflicts with the source.'],['Numerical distortion and preservation','Changing 8% to 80% changes the quantity. Keeping figures, units, and scope can preserve meaning.']].map(([title,text])=>`<div><h4>${title}</h4><p>${text}</p></div>`).join('')}</div></section>`);bindExamples(false);
  }
  else if(route==='/about') render(`${intro('About ContextGuard','An explainable context verification project.','About the project')}<div class="pair">${card('What ContextGuard checks','<p>Compare wording, scope, certainty, and quantities with the source material.</p>')}${card('How to read a finding','<p>Review the evidence, source provenance, and limitations before drawing a conclusion.</p>')}</div><div class="row listing">${primary('Analyze claim')}<a class="button" href="/results-preview">Explore illustrative results</a></div>`);
  else if(route==='/history') render(`${intro('Analysis history','Review saved analyses.')}<div class="card state"><h2>Analysis history unavailable</h2><p>Saved analysis history requires a connected storage service and a confirmed session.</p>${primary('Go to Claim Analyzer')}</div>`);
  else if(/^\/admin(?:-preview)?(?:\/|$)/.test(route)) adminPage(route);
  else notFound();
}
document.addEventListener('click',event=>{
  const anchor=event.target.closest('a');
  if (!anchor||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||anchor.target||anchor.origin!==location.origin||anchor.hash) return;
  event.preventDefault();
  if(anchor.pathname==='/analyze' && anchor.search) analyzerQuery=undefined;
  if(location.pathname==='/results' && request) {request.abort();resultState='cancelled';}
  document.querySelector('#navigation').classList.remove('open');
  document.querySelector('#menu').setAttribute('aria-expanded','false');
  navigate(anchor.pathname+anchor.search);
});
window.addEventListener('popstate',draw);
draw();


