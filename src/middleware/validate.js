const { asyncHandler } = require('../utils/errors');

function validate(schema, source = 'body') {
  return asyncHandler(async (req, res, next) => {
    const parsed = await schema.parseAsync(req[source]);
    if (source === 'query') req.validatedQuery = parsed;
    else req[source] = parsed;
    return next();
  });
}

module.exports = validate;
