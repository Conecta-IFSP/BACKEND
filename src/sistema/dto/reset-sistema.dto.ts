import { Equals } from 'class-validator';

export const CONFIRMACAO_RESET = 'RESETAR';

export class ResetSistemaDto {
  @Equals(CONFIRMACAO_RESET, { message: 'Digite RESETAR para confirmar o reset' })
  confirmacao: string;
}
