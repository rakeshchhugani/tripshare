export const env = {
  port: Number(process.env.PORT || 4000),
  useMockData: process.env.USE_MOCK_DATA !== 'false',
  mysql: {
    host: process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.MYSQL_PORT || 3306),
    database: process.env.MYSQL_DATABASE || 'tripshare',
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD ?? ''
  }
};
