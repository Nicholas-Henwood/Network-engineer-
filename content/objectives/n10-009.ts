/**
 * CompTIA Network+ N10-009 objective map: objective IDs and domain weights only.
 * Titles are short descriptions written in our own words, not CompTIA's wording.
 * Replace this file when the next exam version is released.
 *
 * VERIFY: IDs, domain weights and scope were written from general knowledge on 2026-12-07.
 * Check them against the official N10-009 exam objectives document (listed in docs/VERIFY.md).
 */
import type { ObjectiveMap } from '../schema';

export const n10009: ObjectiveMap = {
  exam: 'CompTIA Network+ N10-009',
  checkedOn: '2026-12-07 (from general knowledge; VERIFY against the official objectives document)',
  domains: [
    { id: 1, title: 'Networking concepts', weight: 23 },
    { id: 2, title: 'Network implementation', weight: 20 },
    { id: 3, title: 'Network operations', weight: 19 },
    { id: 4, title: 'Network security', weight: 14 },
    { id: 5, title: 'Network troubleshooting', weight: 24 },
  ],
  objectives: [
    { id: '1.1', domain: 1, title: 'The OSI reference model and what happens at each layer' },
    {
      id: '1.2',
      domain: 1,
      title: 'Network appliances, applications and functions, and how they differ',
    },
    { id: '1.3', domain: 1, title: 'Cloud concepts and the ways to connect to cloud services' },
    { id: '1.4', domain: 1, title: 'Common ports, protocols, services and traffic types' },
    {
      id: '1.5',
      domain: 1,
      title: 'Transmission media and transceivers, and how to choose between them',
    },
    { id: '1.6', domain: 1, title: 'Network topologies, architectures and types' },
    { id: '1.7', domain: 1, title: 'Working with IPv4 addressing, including subnetting' },
    {
      id: '1.8',
      domain: 1,
      title: 'How modern network environments are changing (SDN, zero trust, IPv6 and more)',
    },
    { id: '2.1', domain: 2, title: 'How routing technologies work' },
    { id: '2.2', domain: 2, title: 'Configuring switching technologies and features' },
    { id: '2.3', domain: 2, title: 'Choosing and configuring wireless devices and technologies' },
    { id: '2.4', domain: 2, title: 'What matters when installing equipment physically' },
    {
      id: '3.1',
      domain: 3,
      title: 'Organisational processes and procedures, such as documentation and change management',
    },
    { id: '3.2', domain: 3, title: 'Using network monitoring technologies' },
    { id: '3.3', domain: 3, title: 'Disaster recovery concepts' },
    { id: '3.4', domain: 3, title: 'Putting IPv4 and IPv6 network services in place' },
    { id: '3.5', domain: 3, title: 'Ways to reach and manage network devices' },
    { id: '4.1', domain: 4, title: 'Why basic network security concepts matter' },
    { id: '4.2', domain: 4, title: 'Types of attacks and their effect on a network' },
    { id: '4.3', domain: 4, title: 'Applying security features, defences and solutions' },
    { id: '5.1', domain: 5, title: 'The structured troubleshooting method' },
    { id: '5.2', domain: 5, title: 'Troubleshooting cabling and physical interface problems' },
    { id: '5.3', domain: 5, title: 'Troubleshooting network service problems' },
    { id: '5.4', domain: 5, title: 'Troubleshooting performance problems' },
    {
      id: '5.5',
      domain: 5,
      title: 'Choosing the right tool or protocol to solve a network problem',
    },
  ],
};
