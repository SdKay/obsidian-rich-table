// The embed layer as a host that installs nothing would ship it: no YAML reader, no language.
import * as embed from '../../../../src/embed';
(window as unknown as { RT: unknown }).RT = embed;
