const emailValidator = require('./emailValidator');
const fileValidator = require('./fileValidator');
const formDataValidator = require('./formDataValidator');
const passwordValidator = require('./passwordValidator');
const fieldValidator = require('./fieldValidator');

module.exports = {
  ...emailValidator,
  ...fileValidator,
  ...formDataValidator,
  ...passwordValidator,
  ...fieldValidator,
  emailValidator,
  fileValidator,
  formDataValidator,
  passwordValidator,
  fieldValidator,
};
