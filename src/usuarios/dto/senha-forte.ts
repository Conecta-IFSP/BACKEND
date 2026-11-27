import { Matches } from 'class-validator';

export const SenhaForte = () =>
  Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d])/, {
    message: 'Use letra maiúscula, letra minúscula, número e símbolo na senha',
  });
