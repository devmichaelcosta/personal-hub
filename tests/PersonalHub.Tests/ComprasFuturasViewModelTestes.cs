using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Mvc.ModelBinding.Binders;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Primitives;
using PersonalHub.Web.Models.ViewModels;
using Xunit;

namespace PersonalHub.Tests;

public sealed class ComprasFuturasViewModelTestes
{
    [Fact]
    public void ValidacaoEmPtBr_DeveAceitarPrecoAlvoVazio()
    {
        AssertValidacaoEmPtBr(precoAlvo: null);
    }

    [Fact]
    public async Task BindingEValidacaoEmPtBr_DeveAceitarPrecoDigitadoComVirgula()
    {
        CultureInfo cultura = CultureInfo.GetCultureInfo("pt-BR");
        CultureInfo culturaAnterior = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = cultura;
            FormCollection form = new(new Dictionary<string, StringValues>
            {
                [nameof(CadastroCompraFuturaViewModel.PrecoAlvo)] = "1250,50"
            });
            FormValueProvider valueProvider = new(BindingSource.Form, form, cultura);
            EmptyModelMetadataProvider metadataProvider = new();
            ModelMetadata metadata = metadataProvider.GetMetadataForType(typeof(decimal?));
            ActionContext actionContext = new(new DefaultHttpContext(), new RouteData(), new ActionDescriptor());
            ModelBindingContext bindingContext = DefaultModelBindingContext.CreateBindingContext(
                actionContext,
                valueProvider,
                metadata,
                bindingInfo: null,
                modelName: nameof(CadastroCompraFuturaViewModel.PrecoAlvo));

            using ILoggerFactory loggerFactory = LoggerFactory.Create(_ => { });
            SimpleTypeModelBinder binder = new(typeof(decimal?), loggerFactory);
            await binder.BindModelAsync(bindingContext);

            Assert.True(
                bindingContext.Result.IsModelSet,
                string.Join(
                    "; ",
                    bindingContext.ModelState.Values.SelectMany(state => state.Errors).Select(error => error.ErrorMessage)));
            Assert.Equal(1250.50m, bindingContext.Result.Model);
            Assert.Empty(bindingContext.ModelState.SelectMany(item => item.Value!.Errors));

            CadastroCompraFuturaViewModel model = new()
            {
                Links = ["https://loja.example/produto"],
                PrecoAlvo = (decimal?)bindingContext.Result.Model
            };
            List<ValidationResult> erros = [];

            bool valido = Validator.TryValidateObject(
                model,
                new ValidationContext(model),
                erros,
                validateAllProperties: true);

            Assert.True(valido, string.Join(" ", erros));
        }
        finally
        {
            CultureInfo.CurrentCulture = culturaAnterior;
        }
    }

    private static void AssertValidacaoEmPtBr(decimal? precoAlvo)
    {
        CultureInfo culturaAnterior = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("pt-BR");
            CadastroCompraFuturaViewModel model = new()
            {
                Links = ["https://loja.example/produto"],
                PrecoAlvo = precoAlvo
            };
            List<ValidationResult> erros = [];

            bool valido = Validator.TryValidateObject(
                model,
                new ValidationContext(model),
                erros,
                validateAllProperties: true);

            Assert.True(valido, string.Join(" ", erros));
        }
        finally
        {
            CultureInfo.CurrentCulture = culturaAnterior;
        }
    }
}
