import { postReviewed } from '../services/comments';
import { repositorySettings } from '../services/access';
import { saveIncident } from '../services/orchestrator';
import { experimentAction } from '../services/experiments';
import { panelReport } from '../services/panel';
import Resolver from '@forge/resolver';
const resolver = new Resolver();

for (const operation of ['analyzeIssue', 'getChecks', 'recordCheck']) {
  resolver.define(operation, async req => panelReport(
    String(req.context?.extension?.issue?.key || ''),
    String(req.context.accountId || ''),
    operation === 'recordCheck' ? req.payload ?? {} : undefined,
  ));
}

for (const operation of ['saveExperiment', 'importGithub']) {
  resolver.define(operation, req => experimentAction(
    String(req.context?.extension?.issue?.key || ''), String(req.context.accountId || ''), operation, req.payload,
  ));
}

resolver.define('saveIncident', req =>
  saveIncident(String(req.context?.extension?.issue?.key || ''), req.payload));

for (const operation of ['getConfig', 'testRepository', 'saveConfig']) {
  resolver.define(operation, req => repositorySettings(
    String(req.context.extension?.issue?.key || ''), String(req.context.accountId || ''), operation, req.payload,
  ));
}

resolver.define('postClarification', req => postReviewed(
  String(req.context.extension?.issue?.key || ''), String(req.context.accountId || ''), req.payload ?? {},
));

export const handler = resolver.getDefinitions();
