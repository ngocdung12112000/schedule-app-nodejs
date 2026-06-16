import { registerHandler } from './registry';
import { fileReadHandler } from './fileRead.task';
import { fileImportHandler } from './fileImport.task';
import { formFillHandler } from './formFill.task';
import { emailHandler } from './email.task';

registerHandler('FILE_READ', fileReadHandler);
registerHandler('FILE_IMPORT', fileImportHandler);
registerHandler('FORM_FILL', formFillHandler);
registerHandler('EMAIL', emailHandler);
