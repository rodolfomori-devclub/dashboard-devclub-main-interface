import { test, before, after, afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { build } from 'esbuild'

const COMERCIAL = ['/hub', '/daily-kpis', '/kpi-report', '/daily-checklist', '/results', '/comercial/mba', '/ranking', '/materials', '/sales-links',
  '/apoio-vendas', '/manager-notes', '/onboarding/mba', '/onboarding/devclub', '/commissions', '/financial']
const KEY = 'workspace-nav-groups'
let runtime, directory, dom, root, mobile = false
const auth = {
  currentUser: { uid: 'operator', displayName: 'Operadora Teste' }, userRoles: { isAdmin: true }, logout() {},
  hasPermission: permission => auth.userRoles.isAdmin || [].concat(permission).some(id => auth.userRoles[id] === true),
}
function setAuth(permissions = [], isAdmin = false) {
  auth.userRoles = { ...Object.fromEntries(permissions.map(permission => [permission, true])), isAdmin }
}

before(async () => {
  dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://workspace.test', pretendToBeVisual: true })
  for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'localStorage']) globalThis[name] = dom.window[name]
  globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window)
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  window.matchMedia = query => ({ matches: query === '(max-width: 850px)' ? mobile : false, addEventListener() {}, removeEventListener() {} })
  Element.prototype.scrollTo = function () {}
  globalThis.__workspaceNavigationAuth = auth
  directory = await mkdtemp(fileURLToPath(new URL('../.workspace-navigation-', import.meta.url)))
  const contents = `import React,{act} from 'react';import{createRoot}from'react-dom/client';import{MemoryRouter,Link}from'react-router-dom';import WorkspaceLayout from'../src/components/WorkspaceLayout.jsx';export{React,act,createRoot,MemoryRouter,Link,WorkspaceLayout};`
  const result = await build({
    stdin: { contents, resolveDir: directory, sourcefile: 'entry.jsx', loader: 'jsx' }, bundle: true, write: false,
    format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
    plugins: [{ name: 'auth-fixture', setup(builder) {
      builder.onResolve({ filter: /contexts\/AuthContext$/ }, () => ({ path: 'auth', namespace: 'fixture' }))
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const useAuth=()=>globalThis.__workspaceNavigationAuth;', loader: 'js' }))
    } }],
  })
  const path = `${directory}/entry.mjs`
  await writeFile(path, result.outputFiles[0].text)
  runtime = await import(path)
})
beforeEach(() => { localStorage.clear(); mobile = false; setAuth([], true) })
afterEach(async () => { if (root) { await runtime.act(async () => root.unmount()); root = null } })
after(async () => { dom?.window.close(); if (directory) await rm(directory, { recursive: true, force: true }) })

async function mount(path) {
  const { React, MemoryRouter, Link, WorkspaceLayout } = runtime
  root = runtime.createRoot(document.getElementById('root'))
  await runtime.act(async () => root.render(React.createElement(MemoryRouter, { initialEntries: [path] },
    React.createElement(WorkspaceLayout, null, React.createElement(Link, { to: '/results' }, 'Ir para resultados')))))
}
async function remount(path) { await runtime.act(async () => root.unmount()); await mount(path) }
async function click(element) { assert.ok(element, 'Expected a control to click'); await runtime.act(async () => element.click()) }
const toggle = () => document.querySelector('#workspace-navigation button.nav-group-toggle')
const links = () => [...document.querySelectorAll('#workspace-navigation a.workspace-navlink')].map(link => new URL(link.href).pathname)
const comercialLinks = () => [...document.querySelectorAll('#nav-group-comercial a.workspace-navlink')].map(link => new URL(link.href).pathname)
const saved = () => JSON.parse(localStorage.getItem(KEY) || 'null')

test('outside its screens the Comercial group starts closed and holds no links', async () => {
  await mount('/diario')
  assert.equal(document.querySelectorAll('#workspace-navigation button.nav-group-toggle').length, 1)
  assert.equal(toggle().textContent, 'Comercial')
  assert.equal(toggle().getAttribute('aria-expanded'), 'false')
  assert.equal(toggle().hasAttribute('aria-controls'), false)
  assert.equal(document.getElementById('nav-group-comercial'), null)
  assert.ok(links().includes('/diario') && links().includes('/admin'))
  assert.ok(COMERCIAL.every(path => !links().includes(path)), 'Closed links are unmounted, not hidden')
})

test('opening the group shows its screens in order and the choice survives a reload', async () => {
  await mount('/diario')
  await click(toggle())
  assert.equal(toggle().getAttribute('aria-expanded'), 'true')
  assert.equal(toggle().getAttribute('aria-controls'), 'nav-group-comercial')
  assert.deepEqual(comercialLinks(), COMERCIAL)
  assert.deepEqual(saved(), { comercial: true })
  await remount('/diario')
  assert.equal(toggle().getAttribute('aria-expanded'), 'true')
  await click(toggle())
  assert.equal(document.getElementById('nav-group-comercial'), null)
  assert.deepEqual(saved(), { comercial: false })
})

test('a screen inside the group opens it without overwriting the saved choice', async () => {
  localStorage.setItem(KEY, JSON.stringify({ comercial: false }))
  await mount('/kpi-report/seller-1')
  assert.equal(toggle().getAttribute('aria-expanded'), 'true')
  assert.ok(document.querySelector('#nav-group-comercial a[href="/kpi-report"]').classList.contains('active'))
  assert.deepEqual(saved(), { comercial: false })
  await click(toggle())
  assert.ok(toggle().classList.contains('has-active'), 'A closed group still signals that it holds the open screen')
})

test('following a link into a commercial screen opens the group', async () => {
  await mount('/diario')
  assert.equal(toggle().getAttribute('aria-expanded'), 'false')
  await click([...document.querySelectorAll('#workspace-main a')].find(link => link.textContent === 'Ir para resultados'))
  assert.equal(toggle().getAttribute('aria-expanded'), 'true')
  assert.ok(document.querySelector('#nav-group-comercial a[href="/results"]').classList.contains('active'))
  assert.equal(saved(), null)
})

test('a seller whose screens are all commercial sees the group open, without a toggle', async () => {
  setAuth(['hub-home', 'daily-kpis', 'ranking'])
  await mount('/hub')
  assert.equal(toggle(), null)
  assert.equal(document.querySelector('#workspace-navigation .nav-group>p').textContent, 'Comercial')
  assert.deepEqual(links(), ['/hub', '/daily-kpis', '/ranking'])
})

test('damaged saved choices fall back to a closed group without breaking the menu', async () => {
  for (const value of ['{broken', '[true]', 'null', '"comercial"']) {
    localStorage.setItem(KEY, value)
    await mount('/diario')
    assert.equal(toggle().getAttribute('aria-expanded'), 'false', value)
    await click(toggle())
    assert.deepEqual(saved(), { comercial: true }, value)
    await runtime.act(async () => root.unmount()); root = null
  }
})

test('on mobile the menu traps focus, and a closed group never receives it', async () => {
  mobile = true
  await mount('/diario')
  await click(document.querySelector('button.mobile-menu'))
  const focusable = () => [...document.querySelectorAll('#workspace-navigation a[href],#workspace-navigation button:not([disabled])')]
  const tab = async shiftKey => runtime.act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true })) })
  assert.equal(document.activeElement, focusable()[0])
  assert.ok(focusable().every(element => !COMERCIAL.includes(element.getAttribute('href'))))
  await tab(true)
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Sair do sistema')
  await click(toggle())
  assert.ok(focusable().some(element => element.getAttribute('href') === '/financial'))
  focusable().at(-1).focus()
  await tab(false)
  assert.equal(document.activeElement, focusable()[0], 'Tab from the last control returns to the first')
})
