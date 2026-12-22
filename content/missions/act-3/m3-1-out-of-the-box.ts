import { defineMission } from '../../schema';
import { newSwitch } from './states';

const SW = 'a02-sw1';

export default defineMission({
  id: '3.1',
  act: 3,
  title: 'Out of the box',
  summary:
    'A new switch knows nothing yet. Name it, put it on the management network, lock it down and save it.',
  objectives: ['3.5', '2.2', '4.3'],
  codex: 'managing-switches',
  briefing: {
    ticket: 'CHG-3101',
    from: 'noc',
    customer: 'operator',
    context:
      'A02-SW1 has been swapped for a new unit, straight from the box. It is cabled and powered, and the fibre uplink to A01-SW1 is in. The NOC manages every switch over VLAN 99 (10.99.0.0/24) from the jump host jump-01, never over the customers’ networks.',
    task: 'Over the console, name it A02-SW1 and give it 10.99.0.3/24 on VLAN 99. Make its uplink a trunk so VLAN 99 reaches it. Create your own local user, turn on SSH and save. Then prove you can reach it over SSH from jump-01.',
  },
  scenario: {
    site: 'jnb1',
    seed: 3101,
    setup: newSwitch,
    belt: ['tablet', 'laptop', 'console-cable'],
    mentor: [
      {
        on: '^action console a02-sw1$',
        say: 'Lerato: “The console works even when the network doesn’t. That’s why every new switch starts here.”',
      },
      {
        on: '^command a02-sw1 interface [Vv]lan ?99$',
        say: 'Lerato: “The address goes on the VLAN interface, not a port. The switch answers on it wherever VLAN 99 reaches.”',
      },
    ],
  },
  checks: [
    {
      id: 'name',
      type: 'hostnameIs',
      device: SW,
      hostname: 'A02-SW1',
      weight: 10,
      task: 'Name the switch A02-SW1',
      hints: [
        'A switch out of the box is just called “switch”.',
        'Connect the console cable to it in A02 (rear), and open its terminal.',
        'Type "enable", "configure terminal", then "hostname A02-SW1".',
      ],
      debrief: {
        pass: 'The switch has its name, so prompts and logs say which one you’re on.',
        fail: 'The switch didn’t have the name A02-SW1.',
      },
    },
    {
      id: 'address',
      type: 'managementIp',
      device: SW,
      vlan: 99,
      addr: '10.99.0.3',
      weight: 15,
      task: 'Give it 10.99.0.3/24 on VLAN 99',
      hints: [
        'The VLAN must exist before its interface does anything.',
        'Create VLAN 99, then put the address on interface Vlan99.',
        'In configuration mode: "vlan 99", "name MGMT", "exit", "interface vlan 99", "ip address 10.99.0.3 255.255.255.0".',
      ],
      debrief: {
        pass: 'The switch has its management address on the management VLAN.',
        fail: 'The switch didn’t have 10.99.0.3 on interface Vlan99.',
      },
    },
    {
      id: 'reach',
      type: 'trunkCarries',
      port: `${SW}:Ethernet1/49`,
      vlans: [99],
      weight: 15,
      task: 'Let VLAN 99 cross the uplink',
      hints: [
        'An access port carries one VLAN only, VLAN 1 out of the box.',
        'A01-SW1’s end of the uplink is a trunk. Make this end match.',
        'In configuration mode: "interface ethernet 1/49", "switchport mode trunk".',
      ],
      debrief: {
        pass: 'The uplink is a trunk at both ends, so VLAN 99 reaches the new switch.',
        fail: 'The uplink on A02-SW1 wasn’t a trunk carrying VLAN 99.',
      },
    },
    {
      id: 'ssh',
      type: 'sshWorks',
      from: 'jump-01',
      to: SW,
      weight: 25,
      task: 'Turn on SSH with your own local user',
      hints: [
        'SSH needs three things: a user, encryption keys, and SSH itself turned on.',
        'Use a password of at least 8 characters, and remember it.',
        'In configuration mode: "username <your name> secret <password>", "crypto key generate rsa", "ip ssh version 2".',
      ],
      debrief: {
        pass: 'jump-01 can open an SSH session to the switch.',
        fail: 'An SSH session from jump-01 to the switch didn’t open.',
      },
    },
    {
      id: 'proved',
      type: 'happened',
      evidence: ['^note sshLogin jump-01 a02-sw1$'],
      weight: 15,
      task: 'Log in over SSH from jump-01',
      hints: [
        'Don’t just trust the settings: try it the way the NOC will.',
        'Open jump-01’s terminal, and connect from there.',
        'On jump-01, run "ssh <your user>@10.99.0.3" and type your password.',
      ],
      debrief: {
        pass: 'You logged in over SSH, the way the NOC will reach the switch from now on.',
        fail: 'You didn’t log in to the switch over SSH from jump-01.',
      },
    },
    {
      id: 'saved',
      type: 'configSaved',
      device: SW,
      weight: 20,
      task: 'Save the configuration',
      hints: [
        'Settings you type are only in use until the switch restarts.',
        'Save them as the startup configuration.',
        'In privileged mode, run "write memory" (or "copy running-config startup-config").',
      ],
      debrief: {
        pass: 'The configuration is saved, so it survives a restart.',
        fail: 'There were unsaved changes: a power cut would undo your work.',
      },
    },
  ],
  quiz: ['q.3-1.console', 'q.3-1.oob', 'q.3-1.ssh', 'q.3-1.save'],
  debrief: {
    realWorld:
      'Most sites keep a template for a new switch, so every one starts with the same name format, management VLAN, users and security settings. Many also have a separate management network that stays up when the customer networks are down.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 3.5, 2.2 and 4.3', verify: true },
    { kind: 'standard', ref: 'IETF RFC 4253 (SSH transport)', verify: true },
    { kind: 'game', ref: 'Fictional switch CLI, close to common vendor syntax' },
  ],
});
