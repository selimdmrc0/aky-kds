import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';

/** `:id` rota parametresi UUID değilse 400 döner. */
export const CaseIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new BadRequestException('Geçersiz vaka kimliği.'),
});
