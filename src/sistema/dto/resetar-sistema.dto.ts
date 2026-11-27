import { Equals, IsString } from 'class-validator';

export class ResetarSistemaDto {
  @IsString({ message: 'Informe a senha do administrador' })
  senha: string;

  @Equals('RESET', { message: 'Digite RESET para confirmar' })
  confirmacao: string;
}
