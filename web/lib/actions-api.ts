/* Browser-side client for /api/actions. Every call throws an Error with a readable message on failure. */
import { call, json } from './http';
import { ACTIONS_API, actionUrl, type ActionInput, type FollowUpAction } from './actions';

export const actionsApi = {
  list: () => call<FollowUpAction[]>(ACTIONS_API),
  add: (input: ActionInput) => call<FollowUpAction>(ACTIONS_API, json('POST', input)),
  setStage: (id: number, stage: number) => call<FollowUpAction>(actionUrl(id), json('PATCH', { stage })),
};
