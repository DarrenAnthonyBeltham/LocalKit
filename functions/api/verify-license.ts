import { verifyLicenseRequest, type LicenseEnv } from '../../api/_verify-license';

export const onRequestPost: PagesFunction<LicenseEnv> = async (context) => {
  return verifyLicenseRequest(context.request, context.env);
};
