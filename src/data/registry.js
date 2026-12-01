import realm1 from './realms/realm1.json';
import realm2 from './realms/realm2.json';
import realm3 from './realms/realm3.json';
import realm4 from './realms/realm4.json';
import realm5 from './realms/realm5.json';
import realm6 from './realms/realm6.json';
import realm7 from './realms/realm7.json';
import stratford from './maps/stratford.json';
import orchard from './maps/orchard.json';
import heath from './maps/heath.json';
import venice from './maps/venice.json';
import arden from './maps/arden.json';
import elsinore from './maps/elsinore.json';
import globe from './maps/globe.json';
import nexus from './maps/nexus.json';

export const REALMS = [
  { id: 1, realm: realm1, map: stratford },
  { id: 2, realm: realm2, map: orchard },
  { id: 3, realm: realm3, map: heath },
  { id: 4, realm: realm4, map: venice },
  { id: 5, realm: realm5, map: arden },
  { id: 6, realm: realm6, map: elsinore },
  { id: 7, realm: realm7, map: globe }
];

export const NEXUS_MAP = nexus;

export const realmById = (id) => REALMS.find((entry) => entry.id === id);

export const shortTitle = (realm) => realm.title.replace(/^Realm \d+: /, '');
