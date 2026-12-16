import "./tokens.css";
export { default as PlatformErrorState } from "./PlatformErrorState.vue";
export { default as PlatformLogin } from "./PlatformLogin.vue";
export { default as PlatformWatermark } from "./PlatformWatermark.vue";
export { useLatestRequest } from "./composables/useLatestRequest.js";
export { LatestRequestPolicy } from "./composables/latest-request-policy.js";
export type { RequestCommitPolicy, RequestToken } from "./composables/latest-request-policy.js";
export type {
  LatestRequestCallbacks,
  LatestRequestController,
} from "./composables/useLatestRequest.js";
export type {
  PlatformErrorStateProps,
  PlatformLoginCredentials,
  PlatformLoginProps,
  PlatformWatermarkConfig,
  PlatformWatermarkProps,
} from "./component-types.js";
export {
  createUserWatermarkText,
  getLeafDepartmentName,
  useUserWatermark,
} from "./watermark/user-watermark.js";
export type {
  UserWatermarkClient,
  UserWatermarkIdentity,
  UseUserWatermarkOptions,
} from "./watermark/user-watermark.js";
export { default as PlatformQueryState } from "./PlatformQueryState.vue";
export { default as PlatformTheme } from "./PlatformTheme.vue";
export { usePlatformOverlayTarget } from "./theme.js";
