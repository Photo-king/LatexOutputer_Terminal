const content = document.querySelector('#content');
const status = document.querySelector('#status');
const follow = document.querySelector('#follow');
const latest = document.querySelector('#latest');
const submission = document.querySelector('.submission');
const receipt = document.querySelector('#receipt');
let version, source, pending;
let inputs = [];
follow.checked = localStorage.getItem('studyview-follow') === 'true';

// Tokenize math before Markdown parses backslashes and underscores. Code is untouched.
marked.use({extensions: [{
  name: 'math', level: 'inline',
  start(src) { const i = src.search(/\\\(|\\\[|\$/); return i < 0 ? undefined : i; },
  tokenizer(src) {
    const pairs = [['\\[', '\\]', true], ['\\(', '\\)', false], ['$$', '$$', true], ['$', '$', false]];
    for (const [open, close, display] of pairs) {
      if (!src.startsWith(open)) continue;
      let end = open.length;
      while ((end = src.indexOf(close, end)) !== -1) {
        if (src[end - 1] !== '\\') break;
        end += close.length;
      }
      if (end < 0 || end === open.length) continue;
      const text = src.slice(open.length, end);
      if (open === '$' && (text.includes('\n') || /^\s|\s$/.test(text))) continue;
      return {type: 'math', raw: src.slice(0, end + close.length), text, display};
    }
  },
  renderer(token) {
    return katex.renderToString(token.text, {displayMode: token.display, throwOnError: false, trust: false, strict: 'ignore', output: 'htmlAndMathml'});
  }
}]});

function display(data) {
  content.innerHTML = DOMPurify.sanitize(marked.parse(data.text), {ADD_TAGS: ['annotation'], ADD_ATTR: ['encoding']});
  source = data.text;
  version = data.version;
  pending = null;
  latest.hidden = true;
  inputs = [];
  receipt.textContent = '';
  if (source.startsWith('<!-- studyview:quiz -->\n')) {
    for (const heading of content.querySelectorAll('h2')) {
      const match = heading.textContent.match(/^(Q[1-9]\d*)\. /);
      if (!match) continue;
      const id = match[1];
      const label = document.createElement('label');
      label.className = 'answer-label';
      label.textContent = id + ' · 你的答案';
      const field = document.createElement('textarea');
      const key = 'studyview-draft:' + version + ':' + id;
      field.name = id;
      field.required = true;
      field.value = localStorage.getItem(key) || '';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '提交 ' + id;
      const feedback = document.createElement('span');
      feedback.setAttribute('role', 'status');
      button.onclick = () => submitAnswers([field], button, feedback);
      field.oninput = () => {
        feedback.textContent = '';
        receipt.textContent = '';
        try { localStorage.setItem(key, field.value); }
        catch { receipt.textContent = '本机草稿空间不足，请在关闭页面前提交。'; }
      };
      label.append(field);
      let end = heading;
      while (end.nextElementSibling && end.nextElementSibling.tagName !== 'H2') end = end.nextElementSibling;
      end.after(label, button, ' ', feedback);
      inputs.push(field);
    }
  }
  submission.hidden = !inputs.length;
  status.textContent = '已显示当前内容';
}

function showLatest() {
  if (pending) display(pending);
}
latest.onclick = showLatest;
follow.onchange = () => {
  localStorage.setItem('studyview-follow', follow.checked);
  if (follow.checked) showLatest();
};

document.querySelector('#submit').onclick = event => submitAnswers(inputs, event.currentTarget, receipt);

async function submitAnswers(fields, button, feedback) {
  const submittedVersion = version;
  const answers = Object.fromEntries(fields.map(field => [field.name, field.value]));
  const empty = fields.find(field => !field.value.trim());
  if (empty) { empty.focus(); feedback.textContent = '请先填写 ' + empty.name + '。'; return; }
  button.disabled = true;
  try {
    const result = await fetch('/api/submissions', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({questions: source, answers})});
    if (!result.ok) throw new Error();
    const {receipt: id} = await result.json();
    if (version === submittedVersion && fields.every(field => field.value === answers[field.name]))
      feedback.textContent = '已提交 ' + id.slice(0, 12) + '。回到对话说“判题”即可。';
  } catch {
    if (version === submittedVersion) feedback.textContent = '提交失败，答案仍在本页，可重试。';
  } finally { button.disabled = false; }
}

async function refresh() {
  try {
    const response = await fetch('/api/content', {cache: 'no-store'});
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (!version) display(data);
    else if (data.version !== version && follow.checked) {
      display(data);
      window.scrollTo(0, document.body.scrollHeight);
    } else if (data.version !== version) {
      pending = data;
      latest.hidden = false;
      status.textContent = '有新内容 · 当前页已保留';
    } else {
      pending = null;
      latest.hidden = true;
      status.textContent = '已显示当前内容';
    }
  } catch {
    status.textContent = '连接中断，正在重试 · 已显示的内容仍可阅读';
  } finally { setTimeout(refresh, 1000); }
}
document.documentElement.dataset.theme = localStorage.getItem('studyview-theme') || '';
document.querySelector('#theme').onclick = () => {
  const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'light' : 'dark';
  localStorage.setItem('studyview-theme', document.documentElement.dataset.theme);
};
refresh();
