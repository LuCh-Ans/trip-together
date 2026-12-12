import type {FullResult, Reporter, TestCase, TestResult, TestStep} from '@playwright/test/reporter';
import {mkdir, rm, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

function safe(text: string) {
  for (const key of ['SMOKE_TEST_EMAIL', 'SMOKE_TEST_PASSWORD']) {
    const secret = process.env[key];
    if (secret) text = text.split(secret).join('[hidden]');
  }
  return text.replace(/([?&](?:apikey|access_token|refresh_token|code)=)[^&\s"'<>]+/gi, '$1[hidden]');
}
const escape = (text: string) => text.replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]!));

export default class SafeReporter implements Reporter {
  private results: {name: string; status: string; error: string; steps: {name: string; status: string}[]}[] = [];

  onStepBegin(_test: TestCase, _result: TestResult, step: TestStep) {
    if (step.category === 'test.step') console.log(`  → ${safe(step.title)}`);
  }
  onStdOut() { /* Do not forward arbitrary test/browser output containing credentials. */ }
  onStdErr() {}
  onError() {console.error('Smoke runner failed before a test could complete. Check browser installation and configuration.');}

  onTestEnd(test: TestCase, result: TestResult) {
    const steps: {name: string; status: string}[] = [];
    function collect(items: TestStep[]) {
      for (const step of items) {
        if (step.category === 'test.step') steps.push({name: safe(step.title), status: step.error ? 'failed' : 'passed'});
        collect(step.steps);
      }
    }
    collect(result.steps);
    // Error messages and Playwright's API call logs can reflect fill() values.
    // Keep only fixed explanations, never copy the original error into a report.
    const errors = result.errors.map(error => error.message || '');
    const launchFailed = errors.some(message => /browserType\.launch|Target page, context or browser has been closed/.test(message));
    if (launchFailed && !steps.some(step => step.status === 'failed')) {
      steps.push({name: 'Запустить тестовый браузер', status: 'failed'});
    }
    const error = !errors.length ? '' :
      errors.some(message => message.includes('Set SMOKE_TEST_EMAIL')) ?
        'Задайте SMOKE_TEST_EMAIL и SMOKE_TEST_PASSWORD в .env.smoke.local или окружении.' :
      errors.some(message => message.includes("Executable doesn't exist")) ?
        'Не установлен тестовый браузер. Выполните pnpm smoke:install.' :
      launchFailed ?
        'Тестовый браузер не запустился в этой среде. Повторите pnpm smoke из обычного Терминала.' :
        'Проверка остановилась на отмеченном шаге. Подробный текст ошибки скрыт для защиты учётных данных.';
    const kind = errors.some(message => /intercepts pointer events/.test(message)) ? 'Элемент перекрыт другим элементом.' :
      errors.some(message => /strict mode violation/.test(message)) ? 'Найдено несколько элементов вместо одного.' :
      errors.some(message => /[Tt]imeout|[Tt]imed out/.test(message)) ? 'Истекло время ожидания.' : '';
    const source = result.errors.flatMap(item => [...(item.stack || '').matchAll(/(?:main\.smoke\.spec|support)\.ts:\d+:\d+/g)]).map(match => match[0])[0];
    const detail = error && !launchFailed ? [kind, source ? `Код теста: ${source}` : ''].filter(Boolean).join(' ') : '';
    const entry = {name: safe(test.title), status: result.status, error: [error, detail].filter(Boolean).join(' '), steps};
    this.results.push(entry);
    console.log(`${result.status === 'passed' ? 'PASS' : 'FAIL'} ${entry.name}`);
    if (entry.error) console.log(`  ${entry.error}`);
  }

  async onEnd(result: FullResult) {
    const folder = resolve('playwright-report/smoke');
    await mkdir(folder, {recursive: true});
    await writeFile(resolve(folder, 'results.json'), JSON.stringify({status: result.status, tests: this.results}, null, 2));
    const entries = this.results.map(test => `<section><h2>${escape(test.status)} — ${escape(test.name)}</h2><ol>${test.steps.map(step => `<li class="${step.status}">${escape(step.status)} — ${escape(step.name)}</li>`).join('')}</ol>${test.error ? `<p class="failed">${escape(test.error)}</p>` : ''}</section>`).join('');
    await writeFile(resolve(folder, 'index.html'), `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Trip Together smoke</title><style>body{font:16px system-ui;max-width:950px;margin:40px auto;padding:0 20px}section{border-top:1px solid #ccc;padding:12px 0}.failed{color:#a11616}.passed{color:#17643d}li{margin:8px 0}</style><h1>Trip Together smoke: ${escape(result.status)}</h1><p>Показаны только именованные шаги и краткие ошибки. Учётные данные, DOM, сетевые ответы, trace и видео не сохраняются.</p>${entries}</html>`);
    // Playwright may generate DOM-based error contexts even with tracing off.
    // Remove this run's raw diagnostic directory, never a user's browser profile.
    await rm(resolve('test-results/smoke'), {recursive: true, force: true});
    console.log('Report: playwright-report/smoke/index.html');
  }
}
