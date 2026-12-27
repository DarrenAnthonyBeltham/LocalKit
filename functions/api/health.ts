import { healthCheckRequest, type HealthEnv } from '../../api/_health';

export const onRequest: PagesFunction<HealthEnv> = async (context) => {
  return healthCheckRequest(context.request, context.env);
};
