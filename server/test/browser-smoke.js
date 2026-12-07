import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, rm, readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { chromium } from 'playwright';

const projectRoot = path.resolve('..');
const artifactDir = path.join(projectRoot, '.test-artifacts');
const tempDir = await mkdtemp(path.join(tmpdir(), 'examprep-browser-'));
process.env.UPLOAD_DIR = path.join(tempDir, 'uploads');
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.NODE_ENV = 'test';
process.env.MAIL_MODE = 'preview';
process.env.MAIL_PREVIEW_DIR = path.join(tempDir, 'mail');
let mongo, server, browser;
const pageErrors = [];

try {
  assert.ok(existsSync(path.join(projectRoot, 'client/dist/index.html')), 'Run npm run build before the browser check.');
  await mkdir(artifactDir, { recursive: true });
  mongo = await MongoMemoryServer.create({ binary: { downloadDir: path.resolve('.mongodb-binaries') }, instance: { storageEngine: 'wiredTiger', dbName: 'examprep_browser_test' } });
  await mongoose.connect(mongo.getUri());
  server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  process.env.CLIENT_ORIGIN = origin;
  const { seedDemo } = await import('../src/seed-data.js');
  const { subjects } = await seedDemo();
  const { createApp } = await import('../src/app.js');
  server.on('request', createApp());
  const executablePath = process.env.BROWSER_PATH || (process.platform === 'win32' ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : undefined);
  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on('pageerror', error => { pageErrors.push(error.message); console.error('Browser error:', error.message); });
  page.on('console', message => {
    if (message.type() === 'error' && /sandbox|content security|refused/i.test(message.text())) console.error('Browser console:', message.text());
  });
  let adminSignIns = 0;
  const signIn = async (email, password = 'ExamPrep123!') => {
    await page.goto(`${origin}/login`);
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: /Resource library/ }).waitFor();
    // Exercise the actual confirmation dialog on the first Admin action; later logins use its API.
    if (email === 'admin@examprep.test' && adminSignIns++ > 0) {
      const confirmation = await context.request.post(`${origin}/api/auth/reauthenticate`, { data: { password } });
      assert.equal(confirmation.status(), 200);
    }
  };
  const signOut = async () => {
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.getByRole('heading', { name: 'Welcome back.' }).waitFor();
  };

  await signIn('viewer@examprep.test');
  await page.locator('.resource-card').first().waitFor();
  assert.equal(await page.locator('.resource-card').count(), 4);
  await page.screenshot({ path: path.join(artifactDir, 'library-desktop.png'), fullPage: true });
  await Promise.all([
    page.waitForResponse(response => response.url().includes('/api/resources?') && response.url().includes('type=pdf') && response.status() === 200),
    page.getByLabel('Filter by format').selectOption('pdf'),
  ]);
  await page.getByRole('link', { name: 'Functional vs non-functional requirements', exact: true }).waitFor();
  assert.equal(await page.locator('.resource-card').count(), 1);
  await page.getByRole('button', { name: /Clear filters/ }).click();
  await page.getByLabel('Search resources', { exact: true }).fill('elicitation');
  await page.getByLabel('Filter by subject').selectOption(subjects[0].id);
  await page.getByLabel('Filter by CLO').selectOption(subjects[0].clos[1].id);
  await Promise.all([
    page.waitForResponse(response => response.url().includes('/api/resources?') && response.url().includes('q=elicitation') && response.status() === 200),
    page.getByRole('button', { name: 'Search', exact: true }).click(),
  ]);
  await page.getByRole('link', { name: 'Requirements elicitation checklist', exact: true }).click();
  await page.locator('.text-preview').waitFor();
  assert.match(await page.locator('.text-preview').textContent(), /Identify stakeholders/);
  await page.getByRole('button', { name: 'Rate 4 stars', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Your rating has been saved' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Rate 4 stars', exact: true }).getAttribute('aria-pressed'), 'true');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download TXT', exact: true }).click()]);
  assert.equal(download.suggestedFilename(), 'elicitation-checklist.txt');
  assert.equal(await download.failure(), null);
  await signOut();

  await page.getByRole('link', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Full name').fill('Browser Test Student');
  await page.getByLabel('Email address').fill('browser-student@examprep.test');
  await page.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.getByRole('heading', { name: /Resource library/ }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Share a resource', exact: true }).count(), 0);
  await signOut();

  await signIn('admin@examprep.test');
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await page.getByRole('heading', { name: 'Resource moderation', exact: true }).waitFor();
  await page.locator('.moderation-item').first().waitFor();
  await page.screenshot({ path: path.join(artifactDir, 'admin-desktop.png'), fullPage: true });
  await page.getByRole('button', { name: 'People', exact: true }).click();
  const userRow = page.getByRole('row').filter({ hasText: 'browser-student@examprep.test' });
  await userRow.getByRole('button', { name: 'Make Contributor', exact: true }).click();
  await page.getByRole('dialog', { name: 'Confirm Admin action', exact: true }).waitFor();
  await page.getByLabel('Admin password', { exact: true }).fill('ExamPrep123!');
  await page.getByRole('button', { name: 'Confirm password', exact: true }).click();
  await userRow.locator('.clo-tag').filter({ hasText: 'Contributor' }).waitFor();
  await page.getByRole('button', { name: 'Subjects & CLOs', exact: true }).click();
  await page.getByRole('button', { name: 'Add subject', exact: true }).click();
  await page.getByLabel('Code', { exact: true }).fill('WEB-101');
  await page.getByLabel('Subject name', { exact: true }).fill('Browser Test Subject');
  await page.getByRole('button', { name: 'Save subject', exact: true }).click();
  const subjectPanel = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Browser Test Subject', exact: true }) });
  await subjectPanel.getByRole('button', { name: 'Add CLO', exact: true }).click();
  await page.getByLabel('CLO code', { exact: true }).fill('CLO-1');
  await page.getByLabel('Description', { exact: true }).fill('Explain the browser-tested workflow.');
  await page.getByRole('button', { name: 'Save CLO', exact: true }).click();
  await subjectPanel.getByText('Explain the browser-tested workflow.', { exact: true }).waitFor();
  await signOut();

  await signIn('browser-student@examprep.test', 'BrowserTest123!');
  await page.getByRole('link', { name: 'Share a resource', exact: true }).click();
  await page.getByLabel('Resource title', { exact: true }).fill('Browser workflow revision notes');
  await page.getByLabel('Description (optional)', { exact: true }).fill('Submitted through the real browser form.');
  await page.getByLabel('Subject', { exact: true }).selectOption(subjects[0].id);
  await page.getByLabel('Course Learning Outcome', { exact: true }).selectOption(subjects[0].clos[0].id);
  await page.getByLabel('Choose your study resource', { exact: true }).setInputFiles({ name: 'browser-notes.txt', mimeType: 'text/plain', buffer: Buffer.from('A study note submitted using the browser.\n') });
  await page.getByRole('button', { name: 'Submit for review', exact: true }).click();
  await page.getByRole('heading', { name: 'Browser workflow revision notes', exact: true }).waitFor();
  await page.getByText('Pending review', { exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Download TXT', exact: true }).count(), 0);
  await signOut();

  await signIn('admin@examprep.test');
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  const submission = page.locator('.moderation-item').filter({ hasText: 'Browser workflow revision notes' });
  await submission.getByRole('button', { name: 'Reject', exact: true }).click();
  await submission.getByLabel('Help the Contributor understand what needs to change').fill('Please add a worked example.');
  await submission.getByRole('button', { name: 'Confirm rejection', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Resource rejected.' }).waitFor();
  await signOut();

  await signIn('browser-student@examprep.test', 'BrowserTest123!');
  await page.getByRole('link', { name: 'My uploads', exact: true }).click();
  await page.getByRole('link', { name: 'Browser workflow revision notes', exact: true }).click();
  await page.getByRole('link', { name: 'Revise and resubmit', exact: true }).click();
  await page.getByRole('heading', { name: 'Revise your resource', exact: true }).waitFor();
  assert.equal(await page.getByLabel('Resource title', { exact: true }).inputValue(), 'Browser workflow revision notes');
  assert.equal(await page.getByLabel('Subject', { exact: true }).inputValue(), subjects[0].id);
  assert.equal(await page.getByLabel('Course Learning Outcome', { exact: true }).inputValue(), subjects[0].clos[0].id);
  await page.getByLabel('Choose your study resource', { exact: true }).setInputFiles({ name: 'browser-corrected.txt', mimeType: 'text/plain', buffer: Buffer.from('A study note submitted using the browser. Worked example added.\n') });
  await page.getByRole('button', { name: 'Resubmit for review', exact: true }).click();
  await page.getByText('Pending review', { exact: true }).waitFor();
  await signOut();

  await signIn('admin@examprep.test');
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await submission.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Resource approved.' }).waitFor();
  await signOut();

  await signIn('viewer@examprep.test');
  await page.getByRole('link', { name: 'Browser workflow revision notes', exact: true }).click();
  await page.locator('.text-preview').waitFor();
  assert.match(await page.locator('.text-preview').textContent(), /submitted using the browser/);
  await page.goto(origin);
  await page.getByRole('link', { name: 'Functional vs non-functional requirements', exact: true }).click();
  await page.locator('iframe.pdf-preview').waitFor();
  const pdfResponse = await context.request.get(new URL(await page.locator('iframe.pdf-preview').getAttribute('src'), origin).href);
  assert.equal(pdfResponse.status(), 200);
  assert.match(pdfResponse.headers()['content-type'], /application\/pdf/);
  await page.waitForLoadState('networkidle');
  // Native PDF rendering runs outside the page's JavaScript lifecycle.
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(artifactDir, 'pdf-preview-desktop.png'), fullPage: true });

  // Exercise the added features through the same screens students and faculty use.
  await page.goto(origin);
  await page.getByLabel('Category', { exact: true }).selectOption('code');
  await page.getByRole('heading', { name: 'Nothing matches just yet', exact: true }).waitFor();
  await page.getByRole('button', { name: /Clear filters/ }).click();
  await signOut();
  await signIn('contributor@examprep.test');
  await page.getByRole('link', { name: 'Share a resource', exact: true }).click();
  await page.getByLabel('Resource title').fill('Python browser example');
  await page.getByLabel('Subject', { exact: true }).selectOption(subjects[0].id);
  await page.getByLabel('Course Learning Outcome').selectOption(subjects[0].clos[0].id);
  await page.getByLabel('Resource category', { exact: true }).selectOption('code');
  await page.getByLabel('Text preview mode').selectOption('python');
  await page.getByLabel('Choose your study resource', { exact: true }).setInputFiles({ name: 'example.txt', mimeType: 'text/plain', buffer: Buffer.from('print("hello")') });
  await page.getByRole('button', { name: 'Submit for review', exact: true }).click();
  await page.getByRole('heading', { name: 'Python browser example', exact: true }).waitFor();
  await signOut();
  await signIn('admin@examprep.test');
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  const codeSubmission = page.locator('.moderation-item').filter({ has: page.getByRole('heading', { name: 'Python browser example', exact: true }) });
  await codeSubmission.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Resource approved.' }).waitFor();
  await page.getByRole('button', { name: 'Analytics', exact: true }).click();
  await page.getByRole('heading', { name: 'Platform analytics', exact: true }).waitFor();
  const exportDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
  assert.equal((await exportDownload).suggestedFilename(), 'examprep-analytics.csv');
  await page.screenshot({ path: path.join(artifactDir, 'analytics-desktop.png'), fullPage: true });
  await signOut();
  await signIn('viewer@examprep.test');
  await page.getByLabel('Category', { exact: true }).selectOption('code');
  await page.getByRole('link', { name: 'Python browser example', exact: true }).click();
  await page.locator('code.language-python .hljs-built_in').waitFor();
  await page.getByLabel('Preview as').selectOption('latex');
  await page.locator('.katex').waitFor();
  await page.getByLabel('Preview as').selectOption('python');
  await page.getByLabel('Peer feedback').selectOption('inaccurate');
  await page.getByLabel('What needs attention?').fill('Please check this example against the syllabus.');
  await page.getByRole('button', { name: 'Send feedback', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Your report has been added' }).waitFor();
  await page.screenshot({ path: path.join(artifactDir, 'code-preview-desktop.png'), fullPage: true });
  await signOut();
  await signIn('admin@examprep.test');
  await page.getByRole('link', { name: 'Administration', exact: true }).click();
  await page.getByLabel('Moderation status').selectOption('flagged');
  await codeSubmission.locator('summary').click();
  await codeSubmission.getByText('Please check this example against the syllabus.', { exact: false }).waitFor();
  await codeSubmission.getByRole('button', { name: 'Resolve reports', exact: true }).click();
  await codeSubmission.waitFor({ state: 'detached' });
  await signOut();
  await signIn('contributor@examprep.test');
  await page.getByRole('link', { name: 'Account & updates', exact: true }).click();
  await page.getByRole('heading', { name: /Notifications/ }).waitFor();
  await page.getByText(/received inaccurate feedback/).waitFor();
  await page.getByLabel('Full name', { exact: true }).fill('Contributor Browser Profile');
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Profile saved.' }).waitFor();
  await page.screenshot({ path: path.join(artifactDir, 'account-desktop.png'), fullPage: true });
  await signOut();
  await page.getByRole('link', { name: 'Forgot password?', exact: true }).click();
  await page.getByLabel('Email address', { exact: true }).fill('viewer@examprep.test');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'password reset instructions' }).waitFor();
  const messages = await Promise.all((await readdir(process.env.MAIL_PREVIEW_DIR)).map(async file => JSON.parse(await readFile(path.join(process.env.MAIL_PREVIEW_DIR, file), 'utf8'))));
  const resetUrl = messages.find(item => item.subject.startsWith('Reset')).text.match(/http[^\s]+/)[0];
  await page.goto(resetUrl);
  await page.getByLabel('New password', { exact: true }).fill('BrowserNewPassword123!');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Password updated.' }).waitFor();
  await signIn('viewer@examprep.test', 'BrowserNewPassword123!');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.resource-card').first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Mobile page must not overflow horizontally.');
  await page.getByRole('button', { name: 'Toggle navigation', exact: true }).click();
  await page.getByRole('link', { name: 'Resource library', exact: true }).waitFor({ state: 'visible' });
  await page.screenshot({ path: path.join(artifactDir, 'library-mobile.png'), fullPage: true });
  assert.deepEqual(pageErrors, [], 'No uncaught browser JavaScript errors');
  console.log('PASS: original workflows plus category filtering, Python/LaTeX rendering, content reports and resolution, analytics CSV, profile editing, notifications, password recovery, mobile layout, and no uncaught JavaScript errors.');
  console.log(`Screenshots: ${artifactDir}`);
} catch (error) {
  console.error(error);
  if (browser) {
    const page = browser.contexts()[0]?.pages()[0];
    if (page) await page.screenshot({ path: path.join(artifactDir, 'browser-failure.png'), fullPage: true }).catch(() => {});
  }
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  await rm(tempDir, { recursive: true, force: true });
}
