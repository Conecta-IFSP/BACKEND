import { IsString, MinLength } from 'class-validator';
import { SenhaForte } from '../../usuarios/dto/senha-forte.js';

export class RedefinirSenhaDto {
  @IsString({ message: 'Solicitação de redefinição inválida' })
  token: string;

  @IsString({ message: 'Informe a nova senha' })
  @MinLength(8, { message: 'A nova senha deve ter pelo menos 8 caracteres' })
  @SenhaForte()
  nova_senha: string;
}
