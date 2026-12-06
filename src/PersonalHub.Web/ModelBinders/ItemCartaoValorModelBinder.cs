using System.Globalization;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace PersonalHub.Web.ModelBinders;

public sealed class ItemCartaoValorModelBinder : IModelBinder
{
    private static readonly CultureInfo CulturaPtBr = CultureInfo.GetCultureInfo("pt-BR");
    private const NumberStyles EstilosNumericos = NumberStyles.Float;

    public Task BindModelAsync(ModelBindingContext bindingContext)
    {
        ArgumentNullException.ThrowIfNull(bindingContext);

        ValueProviderResult valueProviderResult = bindingContext.ValueProvider.GetValue(bindingContext.ModelName);
        if (valueProviderResult == ValueProviderResult.None)
            return Task.CompletedTask;

        bindingContext.ModelState.SetModelValue(bindingContext.ModelName, valueProviderResult);
        string? valorRecebido = valueProviderResult.FirstValue;

        if (string.IsNullOrWhiteSpace(valorRecebido))
        {
            bindingContext.Result = ModelBindingResult.Success(0m);
            return Task.CompletedTask;
        }

        if (decimal.TryParse(valorRecebido, EstilosNumericos, CultureInfo.InvariantCulture, out decimal valor)
            || decimal.TryParse(valorRecebido, EstilosNumericos, CulturaPtBr, out valor))
        {
            bindingContext.Result = ModelBindingResult.Success(valor);
            return Task.CompletedTask;
        }

        bindingContext.ModelState.TryAddModelError(
            bindingContext.ModelName,
            "O valor do item deve ser um número válido.");
        return Task.CompletedTask;
    }
}
