/** Act 3 (switching) played start to finish in the browser, at every set-up. */
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { goToRack, hook, tapControl, tapTarget } from './helpers';
import {
  closeTool,
  command,
  importProgress,
  openTool,
  patch,
  phaseShot,
  portAction,
  printLeadLabel,
  quizAndDebrief,
  resetView,
  startMission,
  verify,
} from './mission-helpers';

const SECRET = 'Ch4ngeMe-now';

/** Run lines one after another in a device's terminal. */
async function run(page: Page, info: TestInfo, device: string, ...lines: string[]) {
  for (const line of lines) await command(page, info, device, line);
}

test.describe('Act 3: switching', () => {
  test('Mission 3.1, Out of the box', async ({ page }, info) => {
    test.setTimeout(300_000);
    await page.goto('/');
    await importProgress(page, ['2.4']);
    await startMission(page, info, '3.1');
    await goToRack(page, info, 'A02', 'rear');
    await openTool(page, info, 'console-cable');
    await tapControl(page, info, 'console-on-a02-sw1');
    await expect(page.getByTestId('console-at')).toBeVisible();
    await phaseShot(page, info, '3.1-3-console');
    await tapControl(page, info, 'console-open');
    await run(
      page,
      info,
      'a02-sw1',
      'enable',
      'configure terminal',
      'hostname A02-SW1',
      'vlan 99',
      'name MGMT',
      'exit',
      'interface vlan 99',
      'ip address 10.99.0.3 255.255.255.0',
      'exit',
      'interface ethernet 1/49',
      'switchport mode trunk',
      'exit',
      `username thandi secret ${SECRET}`,
      'crypto key generate rsa',
      'ip ssh version 2',
      'end',
      'write memory',
    );
    await phaseShot(page, info, '3.1-4-configured');
    await run(page, info, 'jump-01', 'ssh thandi@10.99.0.3', SECRET);
    await phaseShot(page, info, '3.1-5-ssh');
    await closeTool(page, info);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '3.1')).toBe(100);
  });

  test('Mission 3.2, Three tenants', async ({ page }, info) => {
    test.setTimeout(360_000);
    await page.goto('/');
    await importProgress(page, ['3.1']);
    await startMission(page, info, '3.2');
    const vlans = ['vlan 20', 'name SUNVELD', 'vlan 30', 'name MARULA', 'vlan 40', 'name TOLBOS'];
    const trunk = ['interface ethernet 1/49', 'switchport trunk allowed vlan 20,30,40,99'];
    await run(
      page,
      info,
      'a01-sw1',
      'enable',
      'configure terminal',
      ...vlans,
      'interface ethernet 1/1',
      'switchport access vlan 20',
      'interface ethernet 1/10',
      'switchport access vlan 30',
      ...trunk,
      'end',
      'write memory',
    );
    await run(
      page,
      info,
      'a02-sw1',
      'enable',
      'configure terminal',
      ...vlans,
      'interface ethernet 1/5',
      'switchport access vlan 20',
      'interface ethernet 1/10',
      'switchport access vlan 30',
      'interface ethernet 1/20',
      'switchport access vlan 40',
      ...trunk,
      'end',
      'show vlan brief',
    );
    await phaseShot(page, info, '3.2-3-vlans');
    await run(page, info, 'a02-sw1', 'write memory');
    await run(page, info, 'srv-01', 'ping -c 4 10.20.0.12');
    await run(page, info, 'led-01', 'ping -c 4 10.30.0.12');
    await closeTool(page, info);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '3.2')).toBe(100);
  });

  test('Mission 3.3, Storm', async ({ page }, info) => {
    test.setTimeout(300_000);
    await page.goto('/');
    await importProgress(page, ['3.2']);
    await startMission(page, info, '3.3');
    await run(page, info, 'a02-sw1', 'show interfaces counters');
    await phaseShot(page, info, '3.3-3-counters');
    await closeTool(page, info);
    await goToRack(page, info, 'A02', 'rear');
    await phaseShot(page, info, '3.3-4-loop');
    await portAction(page, info, 'a02-sw1:Ethernet1/33', 'unplug');
    await resetView(page, info);
    await tapTarget(page, info, 'port:a02-sw1:Ethernet1/34');
    await expect.poll(async () => (await hook(page, 'hand'))?.kind).toBe('lead');
    await tapControl(page, info, 'bin-lead');
    await expect.poll(() => hook(page, 'hand')).toBeNull();
    for (const sw of ['a01-sw1', 'a02-sw1'])
      await run(
        page,
        info,
        sw,
        'enable',
        'configure terminal',
        'spanning-tree mode rapid',
        'end',
        'write memory',
      );
    await closeTool(page, info);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '3.3')).toBe(100);
  });

  test('Mission 3.4, Two is one', async ({ page }, info) => {
    test.setTimeout(300_000);
    await page.goto('/');
    await importProgress(page, ['3.3']);
    await startMission(page, info, '3.4');
    await goToRack(page, info, 'A02', 'rear');
    await patch(page, info, 'cat6a-2m', 'srv-02:eth1', 'a02-sw1:Ethernet1/6');
    await printLeadLabel(
      page,
      info,
      [
        { rack: 'A02', device: 'srv-02', port: 'eth1' },
        { rack: 'A02', device: 'a02-sw1', port: 'Ethernet1/6' },
      ],
      'A02-U20-ETH1 / A02-U41-ETH1-6',
    );
    await portAction(page, info, 'srv-02:eth1', 'stick-0');
    await portAction(page, info, 'a02-sw1:Ethernet1/6', 'stick-0');
    await run(
      page,
      info,
      'a02-sw1',
      'enable',
      'configure terminal',
      'interface ethernet 1/5',
      'channel-group 1 mode active',
      'interface ethernet 1/6',
      'channel-group 1 mode active',
      'interface port-channel 1',
      'switchport access vlan 20',
      'end',
    );
    await run(page, info, 'srv-02', 'cat /proc/net/bonding/bond0');
    await phaseShot(page, info, '3.4-3-bond');
    await closeTool(page, info);
    // Pull one lead and prove srv-02 stays reachable, then put it back.
    await portAction(page, info, 'a02-sw1:Ethernet1/6', 'unplug');
    await run(page, info, 'srv-01', 'ping -c 4 10.20.0.12');
    await closeTool(page, info);
    await resetView(page, info);
    await tapTarget(page, info, 'port:a02-sw1:Ethernet1/6');
    await expect.poll(() => hook(page, 'hand')).toBeNull();
    await run(page, info, 'a02-sw1', 'write memory');
    await closeTool(page, info);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '3.4')).toBe(100);
  });
});
