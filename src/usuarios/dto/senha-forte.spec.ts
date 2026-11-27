import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateUsuarioDto } from './create-usuario.dto.js';
import { AlterarSenhaDto } from './alterar-senha.dto.js';
import { RedefinirSenhaDto } from '../../auth/dto/redefinir-senha.dto.js';

describe('Senha forte', () => {
  it.each(['senhafraca1', 'SENHAFRACA1', 'SenhaFraca', 'SenhaFraca1', 'Se@1'])('recusa %s', async (senha) => {
    const erros = await validate(plainToInstance(CreateUsuarioDto, { nome: 'Ana', email: 'ana@teste.local', senha }));
    expect(erros.map((erro) => erro.property)).toEqual(['senha']);
  });

  it('aceita maiúscula, minúscula, número e símbolo nos três formulários de senha', async () => {
    const senha = 'Senha@Forte1';
    expect(await validate(plainToInstance(CreateUsuarioDto, { nome: 'Ana', email: 'ana@teste.local', senha }))).toHaveLength(0);
    expect(await validate(plainToInstance(AlterarSenhaDto, { senha_atual: 'antiga', nova_senha: senha }))).toHaveLength(0);
    expect(await validate(plainToInstance(RedefinirSenhaDto, { token: 'abc', nova_senha: senha }))).toHaveLength(0);
    expect(await validate(plainToInstance(AlterarSenhaDto, { senha_atual: 'antiga', nova_senha: 'semsimbolo1A' }))).toHaveLength(1);
    expect(await validate(plainToInstance(RedefinirSenhaDto, { token: 'abc', nova_senha: 'semsimbolo1A' }))).toHaveLength(1);
  });
});
