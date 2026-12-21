<#-- invoice layout -->
<html>
<body>
  <h1>Invoice ${number}</h1>
  <#list lines as line>
    <p>${line.description}: ${line.amount}</p>
  </#list>
</body>
</html>
