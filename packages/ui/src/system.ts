import "./tokens.css";
import "./system/system.css";
import "./system/roles.css";
export { default as PlatformSystemDictionary } from "./system/PlatformSystemDictionary.vue";
export { default as PlatformSystemEntity } from "./system/PlatformSystemEntity.vue";
export { default as PlatformSystemLog } from "./system/PlatformSystemLog.vue";
export { default as PlatformSystemImportTemplate } from "./system/PlatformSystemImportTemplate.vue";
export { default as PlatformSystemMenu } from "./system/PlatformSystemMenu.vue";
export { default as PlatformSystemMessage } from "./system/PlatformSystemMessage.vue";
export { default as PlatformSystemRegion } from "./system/PlatformSystemRegion.vue";
export { default as PlatformSystemRole } from "./system/PlatformSystemRole.vue";
export { default as PlatformSystemSetting } from "./system/PlatformSystemSetting.vue";
export { default as PlatformSystemUser } from "./system/PlatformSystemUser.vue";
export { default as PlatformSystemWeather } from "./system/PlatformSystemWeather.vue";
export {
  departmentEntityConfig,
  postEntityConfig,
  tenantEntityConfig,
} from "./system/entity-config.js";
export { fileLogConfig, loginLogConfig, operationLogConfig } from "./system/log-config.js";
export type {
  SystemEntityConfig,
  SystemFormField,
  SystemLogColumn,
  SystemLogConfig,
  SystemSearchField,
  SystemTableColumn,
  SystemViewProps,
} from "./system/system-types.js";
