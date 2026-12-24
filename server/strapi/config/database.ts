import { required } from '../src/required';

// Without Strapi's type: it asks for host, user and password as well, which the address already holds.
export default () => ({
  connection: {
    client: 'postgres',
    connection: { connectionString: required('DATABASE_URL') },
    pool: { min: 0, max: 10 },
  },
});
